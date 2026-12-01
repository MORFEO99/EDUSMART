import os
import sys
import time
import json
import re
import hashlib
import zipfile
import tempfile
import subprocess
import xml.etree.ElementTree as ET
import requests
from django.conf import settings

def get_gemini_api_key():
    return getattr(settings, 'GEMINI_API_KEY', '') or os.environ.get('GEMINI_API_KEY', '')

def get_openai_api_key():
    return getattr(settings, 'OPENAI_API_KEY', '') or os.environ.get('OPENAI_API_KEY', '')


_PDF_SUBPROCESS_SCRIPT = """
import sys, time
from pypdf import PdfReader
path, max_chars, max_pages = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
t0 = time.monotonic()
out = []
total = 0
reader = PdfReader(path, strict=False)
for page in reader.pages[:max_pages]:
    if time.monotonic() - t0 > 4.5:
        break
    try:
        txt = page.extract_text() or ''
    except Exception:
        txt = ''
    if txt.strip():
        out.append(txt.strip())
        total += len(txt)
        if total >= max_chars:
            break
sys.stdout.write('\\n'.join(out)[:max_chars])
"""


def _extract_pdf_text_isolated(uploaded_file, max_chars=8000, max_pages=6, timeout_sec=6.0):
    """
    Extrae texto de un PDF en un subproceso acotado en páginas, caracteres y tiempo
    para evitar cuelgues o picos de RAM en documentos pesados o corruptos.
    """
    size = getattr(uploaded_file, 'size', None)
    if size and size > 15 * 1024 * 1024:
        print(f"[Doc Extractor] PDF demasiado grande ({size} bytes), omitiendo lectura profunda.")
        return ''

    tmp_path = None
    try:
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(0)
        with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp:
            tmp_path = tmp.name
            if hasattr(uploaded_file, 'chunks'):
                for chunk in uploaded_file.chunks():
                    tmp.write(chunk)
            else:
                tmp.write(uploaded_file.read())

        proc = subprocess.run(
            [sys.executable, '-c', _PDF_SUBPROCESS_SCRIPT, tmp_path, str(max_chars), str(max_pages)],
            capture_output=True,
            text=True,
            encoding='utf-8',
            errors='ignore',
            timeout=timeout_sec,
        )
        if proc.returncode == 0 and proc.stdout:
            return proc.stdout.strip()
        if proc.stderr:
            print(f"[Doc Extractor] Subproceso PDF stderr: {proc.stderr[:250]}")
    except subprocess.TimeoutExpired:
        print("[Doc Extractor] Tiempo agotado extrayendo PDF pesado; se usará título/descripción.")
    except Exception as e:
        print(f"[Doc Extractor] Error en subproceso PDF: {e}")
    finally:
        if hasattr(uploaded_file, 'seek'):
            try:
                uploaded_file.seek(0)
            except Exception:
                pass
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass
    return ''


def extract_text_from_uploaded_file(uploaded_file, max_chars=8000):
    """
    Extrae texto limpio de un archivo Word (.docx) o PDF (.pdf) o texto plano
    para alimentar el generador de cuestionarios con IA.
    """
    if not uploaded_file:
        return ''
    name = (getattr(uploaded_file, 'name', '') or '').lower()
    extracted = []
    try:
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(0)
        if name.endswith('.pdf'):
            pdf_text = _extract_pdf_text_isolated(uploaded_file, max_chars=max_chars)
            if pdf_text:
                extracted.append(pdf_text)
        elif name.endswith('.docx'):
            from docx import Document
            doc = Document(uploaded_file)
            for p in doc.paragraphs:
                if p.text.strip():
                    extracted.append(p.text.strip())
            for table in doc.tables:
                for row in table.rows:
                    row_txt = ' | '.join(c.text.strip() for c in row.cells if c.text.strip())
                    if row_txt:
                        extracted.append(row_txt)
            # Respaldo XML si el documento tiene cuadros de texto o encabezados no leidos por paragraphs
            if len('\n'.join(extracted).strip()) < 60:
                if hasattr(uploaded_file, 'seek'):
                    uploaded_file.seek(0)
                with zipfile.ZipFile(uploaded_file) as zf:
                    if 'word/document.xml' in zf.namelist():
                        xml_bytes = zf.read('word/document.xml')
                        root = ET.fromstring(xml_bytes)
                        ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
                        texts = [el.text.strip() for el in root.findall('.//w:t', ns) if el.text and el.text.strip()]
                        if texts:
                            extracted.append(' '.join(texts))
        elif name.endswith('.txt') or name.endswith('.md') or name.endswith('.csv'):
            raw = uploaded_file.read()
            if isinstance(raw, bytes):
                try:
                    raw = raw.decode('utf-8')
                except UnicodeDecodeError:
                    raw = raw.decode('latin-1', errors='ignore')
            extracted.append(raw)
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(0)
    except Exception as e:
        print(f"[Doc Extractor] Error leyendo '{name}': {e}")
    full_text = re.sub(r'[ \t]+', ' ', '\n'.join(extracted)).strip()
    return full_text[:max_chars]


def _normalize_preguntas_payload(raw_preguntas):
    """Garantiza estructura uniforme (A/B/C/D, puntos, ids secuenciales) en todas las preguntas."""
    clean = []
    if not isinstance(raw_preguntas, list):
        return clean
    for idx, q in enumerate(raw_preguntas, start=1):
        if not isinstance(q, dict):
            continue
        pregunta = str(q.get('pregunta') or '').strip()
        opciones = [str(o).strip() for o in (q.get('opciones') or []) if str(o).strip()]
        if not pregunta or len(opciones) < 2:
            continue
        resp = str(q.get('respuesta_correcta') or 'A').strip().upper()[:1]
        if resp not in ('A', 'B', 'C', 'D'):
            resp = 'A'
        clean.append({
            'id': idx,
            'pregunta': pregunta,
            'tipo': q.get('tipo', 'OPCION_MULTIPLE'),
            'opciones': opciones[:4],
            'respuesta_correcta': resp,
            'explicacion': str(q.get('explicacion') or '').strip(),
            'dificultad': q.get('dificultad', 'INTERMEDIO'),
            'puntos': int(q.get('puntos') or 20),
        })
    if clean:
        pts_each = 100 // len(clean)
        for q in clean:
            q['puntos'] = pts_each
    return clean


def generate_exam_practice(materia_nombre, tema_titulo, tema_descripcion='', nivel_educativo='', cantidad=5, dificultad='INTERMEDIO'):
    """
    Genera un simulador de examen / batería de ejercicios didácticos para estudiantes
    de NIVEL COLEGIO (Secundaria / Bachillerato Escolar) basado en el tema o documento subido por el docente.
    """
    gemini_key = get_gemini_api_key()
    openai_key = get_openai_api_key()

    if gemini_key:
        try:
            result = _call_gemini_api(gemini_key, materia_nombre, tema_titulo, tema_descripcion, nivel_educativo, cantidad, dificultad)
            norm = _normalize_preguntas_payload(result.get('preguntas') if isinstance(result, dict) else [])
            if norm:
                result['preguntas'] = norm
                result['motor_ia'] = 'Google Gemini Flash (Nivel Colegio)'
                return result
        except Exception as e:
            print(f"[AI Service] Error llamando a Gemini API: {e}. Usando motor escolar de respaldo.")

    if openai_key:
        try:
            result = _call_openai_api(openai_key, materia_nombre, tema_titulo, tema_descripcion, cantidad, dificultad)
            norm = _normalize_preguntas_payload(result.get('preguntas') if isinstance(result, dict) else [])
            if norm:
                result['preguntas'] = norm
                result['motor_ia'] = 'OpenAI GPT (Nivel Colegio)'
                return result
        except Exception as e:
            print(f"[AI Service] Error llamando a OpenAI API: {e}. Usando motor escolar de respaldo.")

    doc_result = _generate_practice_from_document_text(
        materia_nombre=materia_nombre,
        tema_titulo=tema_titulo,
        tema_descripcion=tema_descripcion,
        cantidad=cantidad,
        dificultad=dificultad,
    )
    if doc_result and len(doc_result.get('preguntas', [])) > 0:
        return doc_result

    fallback = _generate_school_level_practice(
        materia_nombre=materia_nombre,
        tema_titulo=tema_titulo,
        tema_descripcion=tema_descripcion,
        cantidad=cantidad,
        dificultad=dificultad
    )
    fallback['preguntas'] = _normalize_preguntas_payload(fallback.get('preguntas', []))
    fallback['motor_ia'] = 'Motor Pedagógico EduSmart Escolar (Colegio)'
    return fallback


def _call_gemini_api(api_key, materia, tema, descripcion, nivel, cantidad, dificultad):
    """Llama a la API de Google Gemini calibrada estrictamente para NIVEL COLEGIO / SECUNDARIA."""
    prompt = f"""
Actúa como un profesor de COLEGIO (Educación Secundaria / Bachillerato Escolar) en la materia escolar "{materia}".
IMPORTANTE: Este contenido es exclusivamente para ESTUDIANTES DE COLEGIO (Secundaria). NO utilices nivel ni conceptos universitarios.
El docente de colegio acaba de subir el siguiente tema o documento escolar:
- TEMA: "{tema}"
- CONTENIDO / DOCUMENTO SUBIDO: "{(descripcion or 'Contenido curricular oficial de colegio')[:5500]}"
- CURSO / NIVEL: "{nivel or 'Secundaria'}"
- DIFICULTAD ESCOLAR: {dificultad}

Diseña un simulador de examen escolar con exactamente {cantidad} ejercicios prácticos y didácticos BASADOS DIRECTAMENTE en el contenido del documento/tema anterior.
Requisitos pedagógicos para colegio:
1. Enunciados comprensibles, claros y motivadores para adolescentes de colegio.
2. 4 opciones etiquetadas exactamente con letras A), B), C), D) variando cuál es la correcta.
3. La letra de la opción correcta ("A", "B", "C" o "D").
4. Una explicación paso a paso comprensible para un estudiante de colegio, explicando la regla, fórmula o procedimiento.
5. Nivel de dificultad escolar ('FACIL', 'INTERMEDIO' o 'AVANZADO').

RESPONDE ÚNICAMENTE CON UN OBJETO JSON VÁLIDO SIN TEXTO NI MARKDOWN EXTRA.
Estructura JSON:
{{
  "titulo": "Simulador de Examen: {tema}",
  "descripcion": "Ejercicios de práctica escolar para preparar tu examen de {materia} sobre el tema '{tema}'.",
  "tiempo_limite_minutos": 15,
  "preguntas": [
    {{
      "id": 1,
      "pregunta": "¿Texto del ejercicio escolar?",
      "tipo": "OPCION_MULTIPLE",
      "opciones": [
        "A) Primera opcion",
        "B) Segunda opcion",
        "C) Tercera opcion",
        "D) Cuarta opcion"
      ],
      "respuesta_correcta": "A",
      "explicacion": "Explicación sencilla y paso a paso para el estudiante de colegio.",
      "dificultad": "{dificultad}",
      "puntos": 20
    }}
  ]
}}
"""

    headers = {'Content-Type': 'application/json'}
    base_gen_cfg = {"temperature": 0.3, "responseMimeType": "application/json"}

    last_err = None
    for model_name in ('gemini-2.5-flash', 'gemini-2.0-flash'):
        gen_cfg = dict(base_gen_cfg)
        if model_name.startswith('gemini-2.5'):
            gen_cfg["thinkingConfig"] = {"thinkingBudget": 0}
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": gen_cfg,
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        resp = requests.post(url, headers=headers, json=payload, timeout=9)
        if resp.status_code == 200:
            data = resp.json()
            raw_text = data['candidates'][0]['content']['parts'][0]['text'].strip()
            cleaned = re.sub(r'^```json\s*', '', raw_text)
            cleaned = re.sub(r'\s*```$', '', cleaned)
            return json.loads(cleaned)
        last_err = f"HTTP {resp.status_code} ({model_name}): {resp.text[:200]}"
    raise Exception(last_err or "Gemini API error")


def _call_openai_api(api_key, materia, tema, descripcion, cantidad, dificultad):
    url = "https://api.openai.com/v1/chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    system_prompt = f"Eres un profesor de colegio de secundaria en la asignatura escolar de {materia}. Crea preguntas didácticas de examen escolar en formato JSON estricto basadas en el contenido proporcionado."
    user_prompt = (
        f"Genera exactamente {cantidad} ejercicios escolares de nivel {dificultad} para estudiantes de secundaria "
        f"sobre '{tema}' usando este contenido:\n{(descripcion or '')[:4500]}\n\n"
        f"Devuelve JSON con claves 'titulo', 'descripcion', 'tiempo_limite_minutos', y 'preguntas' (cada pregunta con 'id', 'pregunta', 'tipo', 'opciones' A-D, 'respuesta_correcta' letra A-D, 'explicacion', 'dificultad', 'puntos')."
    )

    payload = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.3
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=9)
    if resp.status_code == 200:
        content = resp.json()['choices'][0]['message']['content']
        return json.loads(content)
    raise Exception(f"OpenAI error {resp.status_code}")


_STOPWORDS_ES = {
    'sobre', 'entre', 'desde', 'hasta', 'donde', 'cuando', 'como', 'para', 'porque',
    'pero', 'aunque', 'mientras', 'todos', 'todas', 'este', 'esta', 'estos', 'estas',
    'aquel', 'aquella', 'puede', 'pueden', 'tienen', 'tiene', 'hacer', 'siendo', 'cada',
    'otros', 'otras', 'mismo', 'misma', 'muy', 'mas', 'tambien', 'ademas', 'forma',
    'manera', 'ejemplo', 'parte', 'dentro', 'fuera', 'segun', 'hacia', 'solo', 'mediante',
    'cual', 'cuales', 'quien', 'quienes', 'siempre', 'nunca', 'durante', 'antes', 'despues',
}


def _place_options_varied(correct_text, distractors, seed_key):
    """Ubica la opción correcta en A/B/C/D de forma distribuida y limpia."""
    letters = ['A', 'B', 'C', 'D']
    pos = int(hashlib.md5(seed_key.encode('utf-8')).hexdigest()[:6], 16) % 4
    unique_dist = []
    for d in distractors:
        d_clean = str(d).strip()
        if d_clean and d_clean.lower() != correct_text.strip().lower() and d_clean not in unique_dist:
            unique_dist.append(d_clean)
    defaults = [
        'Ninguna de las afirmaciones anteriores corresponde al tema estudiado.',
        'Es un concepto contrario que no aplica en este contexto escolar.',
        'Corresponde únicamente a una suposición sin respaldo del tema.',
    ]
    for fb in defaults:
        if len(unique_dist) >= 3:
            break
        if fb not in unique_dist:
            unique_dist.append(fb)

    ordered = unique_dist[:3]
    ordered.insert(pos, correct_text.strip())
    opciones = [f"{letters[i]}) {ordered[i]}" for i in range(4)]
    return opciones, letters[pos]


def _generate_practice_from_document_text(materia_nombre, tema_titulo, tema_descripcion, cantidad=5, dificultad='INTERMEDIO'):
    """
    Construye preguntas didácticas directamente desde definiciones, conceptos y oraciones
    reales extraídas del documento Word/PDF/TXT o descripción subida por el profesor.
    """
    raw = (tema_descripcion or '').strip()
    if not raw or len(raw) < 60:
        return None

    # Limpiar encabezados técnicos agregados por el cargador
    cleaned = re.sub(r'Contenido del documento\s*\([^)]*\)\s*:?', '', raw, flags=re.IGNORECASE).strip()
    raw_segments = re.split(r'(?<=[.!?])\s+|\n+', cleaned)

    oraciones = []
    for seg in raw_segments:
        s = re.sub(r'\s+', ' ', seg).strip(' -•*\t')
        if len(s) < 32 or len(s) > 260:
            continue
        if len(s.split()) < 6:
            continue
        if s.lower().startswith(('página ', 'page ', 'http://', 'https://')):
            continue
        if s not in oraciones:
            oraciones.append(s)

    if not oraciones:
        return None

    clean_t = (tema_titulo or 'Contenido del Documento').replace('"', '').replace("'", "").strip()
    preguntas = []
    generic_bank = _generate_school_level_practice(
        materia_nombre=materia_nombre,
        tema_titulo=tema_titulo,
        tema_descripcion='',
        cantidad=max(cantidad, 5),
        dificultad=dificultad,
    ).get('preguntas', [])

    # Extraer términos clave globales para distractores realistas de completar
    terminos_globales = []
    for s in oraciones:
        for w in re.findall(r'\b[A-Za-zÁÉÍÓÚÑáéíóúñ]{5,}\b', s):
            wl = w.lower()
            if wl not in _STOPWORDS_ES and w not in terminos_globales:
                terminos_globales.append(w)

    for idx, sent in enumerate(oraciones):
        if len(preguntas) >= cantidad:
            break

        # 1) Si el documento contiene definición "Concepto: explicación" o "Concepto es/son ..."
        match_def = re.match(r'^([A-ZÁÉÍÓÚÑ][^:]{2,55}):\s+(.{20,200})$', sent)
        if match_def and len(match_def.group(1).split()) <= 6:
            concepto = match_def.group(1).strip()
            definicion = match_def.group(2).strip().rstrip('.') + '.'
            other_defs = [
                re.sub(r'^[^:]+:\s+', '', o).strip()
                for j, o in enumerate(oraciones) if j != idx and len(o) >= 25
            ]
            other_defs.append(f'Es una magnitud sin relación con "{concepto}" dentro de {materia_nombre}.')
            other_defs.append(f'Es el procedimiento inverso que anula por completo a "{concepto}".')
            opciones, letra = _place_options_varied(definicion, other_defs, f"def_{idx}_{concepto}")
            preguntas.append({
                'id': len(preguntas) + 1,
                'pregunta': f'Según el material de "{clean_t}", ¿qué describe correctamente a "{concepto}"?',
                'tipo': 'OPCION_MULTIPLE',
                'opciones': opciones,
                'respuesta_correcta': letra,
                'explicacion': f'En el documento del docente se define explícitamente: "{sent}".',
                'dificultad': dificultad,
                'puntos': 20,
            })
            continue

        # 2) Pregunta de completar término clave real dentro de una oración del documento
        palabras_sent = [
            w for w in re.findall(r'\b[A-Za-zÁÉÍÓÚÑáéíóúñ]{5,}\b', sent)
            if w.lower() not in _STOPWORDS_ES
        ]
        if palabras_sent and idx % 2 == 1:
            target_word = max(palabras_sent, key=len)
            enunciado_blanco = re.sub(r'\b' + re.escape(target_word) + r'\b', '________', sent, count=1)
            dist_words = [w for w in terminos_globales if w.lower() != target_word.lower()][:5]
            opciones, letra = _place_options_varied(target_word, dist_words, f"cloze_{idx}_{target_word}")
            preguntas.append({
                'id': len(preguntas) + 1,
                'pregunta': f'Completa el enunciado extraído de la guía de "{clean_t}": "{enunciado_blanco}"',
                'tipo': 'OPCION_MULTIPLE',
                'opciones': opciones,
                'respuesta_correcta': letra,
                'explicacion': f'El texto del documento establece textualmente: "{sent}".',
                'dificultad': dificultad,
                'puntos': 20,
            })
            continue

        # 3) Pregunta de comprensión sobre afirmación directa del documento
        otras = [o for j, o in enumerate(oraciones) if j != idx]
        distractores = [
            f'El documento indica que "{clean_t}" no guarda ninguna relación con {materia_nombre}.',
            f'Según el texto, los principios de "{clean_t}" nunca pueden aplicarse a ejercicios reales.',
        ]
        if otras:
            # Invertir ligeramente sentido de otra afirmación para distractor verosímil
            distractores.append(f'No es cierto que {otras[0][0].lower() + otras[0][1:].rstrip(".")}.')
        opciones, letra = _place_options_varied(sent.rstrip('.') + '.', distractores, f"comp_{idx}_{sent[:20]}")
        preguntas.append({
            'id': len(preguntas) + 1,
            'pregunta': f'De acuerdo con el documento de "{clean_t}", ¿cuál de las siguientes afirmaciones es correcta?',
            'tipo': 'OPCION_MULTIPLE',
            'opciones': opciones,
            'respuesta_correcta': letra,
            'explicacion': f'Concepto tomado directamente del contenido subido: "{sent}".',
            'dificultad': dificultad,
            'puntos': 20,
        })

    # Completar si el documento tuvo pocas oraciones
    for gq in generic_bank:
        if len(preguntas) >= cantidad:
            break
        preguntas.append(dict(gq))

    preguntas = _normalize_preguntas_payload(preguntas[:cantidad])
    if not preguntas:
        return None

    return {
        'titulo': f'Evaluación IA: {clean_t}',
        'descripcion': f'Cuestionario generado automáticamente a partir del contenido y documento subido en {materia_nombre} sobre "{clean_t}".',
        'tiempo_limite_minutos': max(10, len(preguntas) * 3),
        'preguntas': preguntas,
        'motor_ia': 'Motor Pedagógico EduSmart (Basado en Documento)',
    }


# ==============================================================================
# MOTOR PEDAGÓGICO DE NIVEL COLEGIO (Secundaria / Bachillerato)
# Materias: Matemáticas, Lenguaje, Física, Química, Biología, Historia/Sociales
# ==============================================================================
def _generate_school_level_practice(materia_nombre, tema_titulo, tema_descripcion, cantidad=5, dificultad='INTERMEDIO'):
    m = (materia_nombre or '').lower()
    t = (tema_titulo or 'Contenido de la Lección').strip()
    clean_t = t.replace('"', '').replace("'", "")

    preguntas = []

    # 1. MATEMÁTICAS ESCOLAR (Álgebra, Aritmética, Geometría, Ecuaciones, Regla de 3)
    if any(k in m for k in ['matemát', 'algebra', 'álgebra', 'aritmet', 'geometr', 'trigonomet']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el tema de \"{clean_t}\", al resolver una ecuación o expresión matemática, ¿cuál es la regla fundamental de los signos y despeje?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Lo que está sumando en un miembro pasa al otro miembro a restar, y lo que está multiplicando pasa a dividir.",
                    "B) Todos los números negativos pasan al otro lado siempre multiplicando por cero.",
                    "C) Se pueden borrar los números a la izquierda si no tienen variable x.",
                    "D) El signo positivo siempre se convierte en multiplicación al pasar el signo igual."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Principio de transposición de términos en álgebra de colegio: para despejar la incógnita 'x', aplicamos la operación inversa en ambos miembros de la ecuación.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"Problema práctico de \"{clean_t}\": Si un problema escolar nos pide hallar el valor desconocido y tenemos la relación proporcional directa (regla de tres), ¿cómo se calcula?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Multiplicando en cruz los valores conocidos y dividiendo entre el término restante.",
                    "B) Sumando los tres números y restándoles diez.",
                    "C) Dividiendo únicamente los dos primeros números sin considerar la incógnita.",
                    "D) Elevando al cuadrado todos los números del problema."
                ],
                "respuesta_correcta": "A",
                "explicacion": "En proporcionalidad directa de colegio: si a/b = c/x, entonces x = (b · c) / a. Se multiplican los extremos conocidos en cruz y se divide entre el opuesto.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"En la simplificación de términos semejantes en \"{clean_t}\", ¿qué elementos se pueden sumar o restar entre sí?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Únicamente los términos que tienen exactamente la misma parte literal y los mismos exponentes (ej: 3x² con 5x²).",
                    "B) Cualquier número con cualquier letra sin importar el exponente.",
                    "C) Solo los números que no tienen letras.",
                    "D) Las letras x con las letras y directamente sumando sus coeficientes."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Regla de álgebra escolar: dos términos son semejantes solo si comparten las mismas variables con iguales exponentes. Por ejemplo: 3x² + 5x² = 8x².",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"Si en una prueba de \"{clean_t}\" obtienes una solución y el profesor te pide comprobar tu resultado, ¿qué debes hacer?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Reemplazar el valor hallado en la ecuación original y verificar que el lado izquierdo sea igual al lado derecho.",
                    "B) Volver a copiar el enunciado con letra más clara.",
                    "C) Cambiar el signo del resultado final para asegurarse.",
                    "D) Asumir que está bien si el número resultante es entero y positivo."
                ],
                "respuesta_correcta": "A",
                "explicacion": "La comprobación en matemáticas de colegio consiste en sustituir el valor de 'x' en la igualdad inicial. Si 2x + 4 = 10 y x = 3, verificamos: 2(3) + 4 = 10 (se cumple).",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"Al aplicar la jerarquía de operaciones en un ejercicio de examen de \"{clean_t}\", ¿cuál es el orden correcto de resolución?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) 1° Paréntesis y corchetes, 2° Potencias y raíces, 3° Multiplicaciones y divisiones, 4° Sumas y restas.",
                    "B) Siempre de derecha a izquierda resolviendo primero las sumas.",
                    "C) Primero las restas, luego los paréntesis y al final las multiplicaciones.",
                    "D) En cualquier orden aleatorio, el resultado matemático nunca cambia."
                ],
                "respuesta_correcta": "A",
                "explicacion": "La jerarquía matemática escolar (PEMDAS): primero signos de agrupación (), luego potencias/raíces, después multiplicaciones/divisiones y finalmente sumas/restas.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            }
        ]

    # 2. LENGUAJE Y COMUNICACIÓN / LITERATURA ESCOLAR
    elif any(k in m for k in ['lengua', 'literatura', 'español', 'espanol', 'comunicac', 'redacc', 'gramát', 'gramat']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el tema escolar de \"{clean_t}\", ¿cuál es la regla de acentuación para las palabras agudas?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Llevan tilde cuando terminan en las letras 'N', 'S' o en 'VOCAL' (ej: canción, compás, papá).",
                    "B) Llevan tilde siempre sin importar en qué letra terminen.",
                    "C) Solo llevan tilde cuando terminan en cualquier consonante menos N o S.",
                    "D) Nunca llevan tilde en ningún caso en el idioma español."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Regla ortográfica de colegio: las palabras agudas tienen la sílaba tónica en la última posición y se tildan si terminan en N, S o vocal.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"En el análisis de oraciones sobre \"{clean_t}\", ¿cómo se identifica el Sujeto de una oración?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Preguntándole al verbo principal: '¿Quién?' o '¿Quiénes?' realizan o experimentan la acción.",
                    "B) Es siempre la primera palabra que aparece en el renglón.",
                    "C) Buscando la palabra más larga del párrafo.",
                    "D) Mirando cuál palabra lleva punto final."
                ],
                "respuesta_correcta": "A",
                "explicacion": "En gramática escolar, para hallar el Sujeto preguntamos al verbo: ¿Quién canta? -> 'Los estudiantes' (Sujeto). Debe concordar en número y persona.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"Identifica la figura literaria trabajada en la lección de \"{clean_t}\" presente en: \"Sus ojos brillaban como dos luceros en la noche\".",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Símil o Comparación (utiliza el nexo explícito 'como').",
                    "B) Hipérbole (exageración desmedida).",
                    "C) Onomatopeya (imitación de un sonido animal).",
                    "D) Antítesis (contraposición de palabras opuestas)."
                ],
                "respuesta_correcta": "A",
                "explicacion": "El símil es una figura retórica escolar que compara dos elementos reales o imaginarios usando conectores comparativos directos como 'como', 'cual' o 'parece'.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"Respecto a los signos de puntuación en \"{clean_t}\", ¿cuándo es obligatorio el uso del punto y aparte?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Al finalizar un párrafo para separar dos ideas o aspectos diferentes dentro del mismo tema general.",
                    "B) En medio de una oración entre el sujeto y el verbo.",
                    "C) Únicamente al final de todo el libro completo.",
                    "D) Cada vez que se escriba un nombre propio de persona."
                ],
                "respuesta_correcta": "A",
                "explicacion": "El punto y aparte separa párrafos distintos; permite ordenar el texto escolar pasando a desarrollar una nueva idea o enfoque.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"En un texto escolar relacionado con \"{clean_t}\", ¿cuál es la diferencia entre un texto narrativo y un texto informativo?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) El narrativo relata una secuencia de hechos reales o ficticios con personajes, mientras que el informativo transmite datos y hechos objetivos de forma clara.",
                    "B) El narrativo solo tiene rimas y versos musicales.",
                    "C) El informativo nunca puede ser leído en las escuelas.",
                    "D) Son exactamente iguales y no existe ninguna diferencia."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Tipología textual en secundaria: los textos narrativos cuentan historias (cuento, fábula, novela) y los informativos explican la realidad (noticia, informe, artículo).",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            }
        ]

    # 3. FÍSICA ESCOLAR (MRU, MRUV, Leyes de Newton, Caída Libre, Vectores)
    elif any(k in m for k in ['física', 'fisica']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el Movimiento Rectilíneo Uniforme (MRU) estudiado en \"{clean_t}\", ¿cuál es la fórmula fundamental que relaciona distancia, velocidad y tiempo?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) d = v · t  (Distancia = Velocidad × Tiempo, con velocidad constante).",
                    "B) d = v / t²  (Distancia = Velocidad dividida entre tiempo al cuadrado).",
                    "C) v = d · t  (Velocidad = Distancia multiplicada por tiempo).",
                    "D) t = v · d  (Tiempo = Velocidad multiplicada por distancia)."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Fórmula dorada de física de colegio para el MRU: Distancia = Velocidad × Tiempo (el triángulo d-v-t). Si v es constante, en 2 segundos a 10 m/s recorre d = 10 × 2 = 20 m.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"Problema escolar de \"{clean_t}\": Un automóvil viaja a una velocidad constante de 20 m/s durante 5 segundos. ¿Qué distancia total recorre?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) 100 metros (calculado mediante d = 20 m/s × 5 s).",
                    "B) 25 metros (restando 20 menos 5).",
                    "C) 4 metros (dividiendo 20 entre 5).",
                    "D) 200 metros (multiplicando por diez arbitrariamente)."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Cálculo directo: d = v · t -> d = (20 m/s) · (5 s) = 100 m. Los segundos se cancelan y el resultado queda en metros.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"De acuerdo con la Segunda Ley de Newton explicada en \"{clean_t}\", ¿cómo se calcula la Fuerza neta sobre un cuerpo de masa 'm' que acelera con 'a'?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) F = m · a  (La fuerza es igual al producto de la masa por la aceleración, medida en Newtons).",
                    "B) F = m / a  (La fuerza es la masa dividida entre la aceleración).",
                    "C) F = m + a  (La fuerza es simplemente la suma de la masa más la velocidad).",
                    "D) F = a / m  (La aceleración dividida por el peso)."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Segunda Ley de Newton de colegio: F = m · a. La unidad de fuerza en el Sistema Internacional es el Newton (N = kg · m/s²).",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"En el fenómeno de Caída Libre en la Tierra correspondiente a \"{clean_t}\", ¿qué valor aproximado tiene la aceleración de la gravedad (g)?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) g ≈ 9.8 m/s² (o redondeado a 10 m/s² en ejercicios escolares).",
                    "B) g ≈ 0 m/s² (los cuerpos no aceleran al caer en el vacío).",
                    "C) g ≈ 100 km/h constantes.",
                    "D) g ≈ 1.6 m/s² (que corresponde a la superficie de la Luna)."
                ],
                "respuesta_correcta": "A",
                "explicacion": "En física de secundaria, la aceleración de la gravedad terrestre es estándar g = 9.8 m/s² hacia el centro de la Tierra.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"¿Qué ocurre con la velocidad de un objeto según la Primera Ley de Newton (Inercia) en relación a \"{clean_t}\"?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Todo cuerpo permanece en reposo o con movimiento rectilíneo uniforme a menos que una fuerza externa neta actúe sobre él.",
                    "B) Los cuerpos siempre se detienen solos de inmediato sin necesidad de fricción.",
                    "C) Los objetos más pesados siempre caen un millón de veces más rápido en el vacío.",
                    "D) Un cuerpo en movimiento cambia de dirección espontáneamente sin ninguna fuerza."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Principio de Inercia de Newton: si la fuerza neta es cero, un cuerpo en reposo sigue quieto y un cuerpo en movimiento continúa a velocidad constante en línea recta.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            }
        ]

    # 4. QUÍMICA ESCOLAR (Tabla Periódica, Átomos, Enlaces, Reacciones, Nomenclatura)
    elif any(k in m for k in ['química', 'quimica']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el estudio escolar del átomo vinculado a \"{clean_t}\", ¿dónde se encuentran los protones y neutrones?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) En el núcleo atómico central, mientras los electrones giran en la corteza u orbitales externos.",
                    "B) Flotando fuera del átomo sin ninguna atracción eléctrica.",
                    "C) En los electrones que rodean al átomo.",
                    "D) En el aire que separa las moléculas únicamente."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Estructura atómica básica de colegio: el núcleo concentra los protones (carga +) y neutrones (sin carga), y la corteza contiene los electrones (carga -).",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"En la Tabla Periódica revisada en \"{clean_t}\", ¿cómo se clasifican los elementos en las columnas verticales?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Grupos o Familias, los cuales comparten propiedades químicas similares y el mismo número de electrones de valencia.",
                    "B) Períodos de tiempo geológico.",
                    "C) Filas horizontales ordenadas por orden alfabético de sus nombres.",
                    "D) Elementos líquidos únicamente."
                ],
                "respuesta_correcta": "A",
                "explicacion": "En química escolar, las columnas verticales son Grupos o Familias (del 1 al 18), y las filas horizontales son los Períodos (del 1 al 7).",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"De acuerdo con la Ley de Conservación de la Masa (Lavoisier) en \"{clean_t}\", ¿qué ocurre en una reacción química balanceada?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) La masa total de los reactivos es exactamente igual a la masa total de los productos; la materia no se crea ni se destruye, solo se transforma.",
                    "B) La mitad de los átomos desaparecen mágicamente en forma de humo.",
                    "C) Los productos siempre pesan el triple que los reactivos originales.",
                    "D) Se crean nuevos elementos químicos que no estaban presentes al inicio."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Ley fundamental de Lavoisier enseñada en secundaria: 'En toda reacción química la materia no se crea ni se destruye, solo se transforma'. Por eso balanceamos ecuaciones.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"¿Qué tipo de enlace químico se forma según \"{clean_t}\" cuando dos no metales comparten uno o más pares de electrones (ej: H₂O)?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Enlace Covalente.",
                    "B) Enlace Iónico (donde se transfieren electrones entre metal y no metal).",
                    "C) Enlace Metálico exclusivo de los clavos de hierro.",
                    "D) Fuerza de gravedad intermolecular."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Enlace covalente en química de colegio: ocurre entre elementos no metálicos que comparten electrones para alcanzar el octeto de estabilidad.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"En la escala de pH estudiada en \"{clean_t}\", ¿qué valor indica que una sustancia es neutra como el agua pura a 25°C?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) pH = 7 (valores menores a 7 son ácidos, y mayores a 7 son básicos o alcalinos).",
                    "B) pH = 0 (ácido sulfúrico concentrado).",
                    "C) pH = 14 (soda cáustica pura).",
                    "D) pH = 100."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Escala de pH escolar: de 0 a 14. El centro exacto (pH 7) es neutro; de 0 a 6.9 es ácido (como el limón) y de 7.1 a 14 es básico (como el jabón).",
                "dificultad": "FACIL",
                "puntos": 20
            }
        ]

    # 5. BIOLOGÍA / CIENCIAS NATURALES ESCOLAR
    elif any(k in m for k in ['biolog', 'natural', 'ciencias naturale', 'ecolog']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el tema de \"{clean_t}\", ¿cuál es el organelo celular encargado de la respiración celular y producción de energía (ATP)?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) La Mitocondria (conocida como la central energética de la célula).",
                    "B) El Aparato de Golgi que empaqueta proteínas.",
                    "C) La pared celular exclusiva de los animales.",
                    "D) Los ribosomas encargados de disolver agua."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Organelos celulares de secundaria: la mitocondria realiza la respiración celular aerobia produciendo ATP (energía vital para la célula).",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"En el proceso de la Fotosíntesis revisado en \"{clean_t}\", ¿qué gas absorben las plantas de la atmósfera y qué gas liberan para la vida?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Absorben Dióxido de Carbono (CO₂) y liberan Oxígeno (O₂) gracias a la luz solar y la clorofila.",
                    "B) Absorben Oxígeno y liberan únicamente vapor de mercurio.",
                    "C) Absorben nitrógeno puro y liberan metano.",
                    "D) No intercambian ningún gas con el ambiente."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Fotosíntesis escolar: las plantas con clorofila absorben agua del suelo, CO₂ del aire y luz solar para producir glucosa y liberar oxígeno vital.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"En el cuerpo humano y en relación a \"{clean_t}\", ¿cuál es la función principal de los glóbulos rojos (eritrocitos)?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Transportar el oxígeno desde los pulmones a todas las células del cuerpo mediante la hemoglobina.",
                    "B) Combatir las infecciones bacterianas como soldados de defensa.",
                    "C) Formar costras y coágulos ante las heridas en la piel.",
                    "D) Digerir las grasas dentro del estómago."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Componentes sanguíneos de colegio: glóbulos rojos (oxígeno con hemoglobina), glóbulos blancos (defensas inmunitarias) y plaquetas (coagulación).",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"¿Qué diferencia esencial distingue a una célula eucariota de una célula procariota en \"{clean_t}\"?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) La célula eucariota posee un núcleo definido rodeado por membrana que protege el ADN; la procariota (bacterias) tiene el ADN disperso en el citoplasma.",
                    "B) Las procariotas son las células de los seres humanos.",
                    "C) Las eucariotas no tienen material genético ni citoplasma.",
                    "D) No existe ninguna diferencia comprobada."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Contenido clave de biología en colegio: Eucariota = con núcleo verdadero (animales, plantas, hongos). Procariota = sin núcleo (bacterias y arqueas).",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"En una cadena trófica o alimentaria del ecosistema en \"{clean_t}\", ¿quiénes ocupan el primer nivel trófico?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Los Productores (organismos autótrofos como plantas y algas que fabrican su propio alimento).",
                    "B) Los Carnívoros finales como los leones y águilas.",
                    "C) Los Descomponedores exclusivamente.",
                    "D) Los herbívoros que no pueden realizar fotosíntesis."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Niveles tróficos escolares: 1° Productores (plantas), 2° Consumidores primarios (herbívoros), 3° Consumidores secundarios (carnívoros) y Descomponedores (hongos/bacterias).",
                "dificultad": "FACIL",
                "puntos": 20
            }
        ]

    # 6. HISTORIA / CIENCIAS SOCIALES / GEOGRAFÍA ESCOLAR
    elif any(k in m for k in ['historia', 'social', 'geograf', 'cívic', 'civic', 'ciudadan']):
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el estudio histórico de \"{clean_t}\", ¿cuál fue la causa principal que motivó los movimientos libertarios de independencia en América Latina?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) El descontento criollo con el monopolio comercial español, la difusión de las ideas de la Ilustración y la invasión napoleónica a España en 1808.",
                    "B) La búsqueda de nuevos planetas en el espacio exterior.",
                    "C) El deseo de pagar impuestos más elevados a la corona europea.",
                    "D) Un conflicto exclusivamente deportivo entre continentes."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Historia escolar: las revoluciones de independencia (1809-1825 en Charcas/Bolivia y América) fueron impulsadas por el descontento criollo frente a la dominación colonial española.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"En geografía de colegio sobre \"{clean_t}\", ¿cómo se divide geográficamente el relieve de Bolivia?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Tres grandes zonas geográficas: Zona Andina o Altiplano, Zona Subandina o Valles, y Zona de los Llanos u Oriente.",
                    "B) Únicamente en islas marítimas y arrecifes de coral.",
                    "C) En un solo desierto plano sin montañas ni ríos.",
                    "D) En doce regiones polares cubiertas permanentemente de nieve."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Geografía de Bolivia en colegio: Zona Andina (Altiplano: La Paz, Oruro, Potosí), Zona de los Valles (Cochabamba, Chuquisaca, Tarija) y Zona de los Llanos (Santa Cruz, Beni, Pando).",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"Respecto a los derechos ciudadanos y la Constitución en \"{clean_t}\", ¿cuál es la ley suprema del Estado que rige a todos los ciudadanos?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) La Constitución Política del Estado.",
                    "B) El reglamento interno de un club deportivo de barrio.",
                    "C) La opinión expresada por un actor famoso en televisión.",
                    "D) Un contrato de compra y venta comercial ordinario."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Cívica escolar: la Constitución Política del Estado es la ley de leyes (Carta Magna) que fundamenta la organización política, derechos y deberes ciudadanos.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"En el acontecimiento histórico de \"{clean_t}\", ¿qué valor tiene el cuidado de los monumentos y patrimonio histórico nacional?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Preserva la memoria colectiva, identidad cultural y raíces de nuestra sociedad para las futuras generaciones.",
                    "B) Ninguno, es mejor destruirlos para edificar fábricas.",
                    "C) Solo tienen valor monetario para venderse a otros países.",
                    "D) No guardan ninguna relación con la historia patria."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Patrimonio cultural en ciencias sociales de colegio: los sitios históricos y monumentos representan la memoria viva de nuestra historia comunitaria.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"¿Cuál es el valor cívico de la Democracia participativa aprendido en la unidad de \"{clean_t}\"?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Garantizar la participación del pueblo mediante el voto libre, el respeto a los derechos humanos y la división de los poderes del Estado.",
                    "B) Que una sola persona tome todas las decisiones sin consultar a nadie.",
                    "C) La prohibición de que las personas expresen sus opiniones de forma pacífica.",
                    "D) Eliminar las elecciones y las leyes vigentes."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Educación cívica escolar: la democracia garantiza la libertad ciudadana, el sufragio universal y la convivencia armónica en sociedad.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            }
        ]

    # 7. MATERIA ESCOLAR GENERAL
    else:
        preguntas = [
            {
                "id": 1,
                "pregunta": f"En el avance escolar del tema \"{clean_t}\" de {materia_nombre}, ¿cuál es el concepto central que debes dominar para tu examen?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Comprender la definición básica, las reglas explicadas por el profesor y sus aplicaciones prácticas en las actividades del aula.",
                    "B) Memorizar palabras sin comprender qué significan en la vida real.",
                    "C) Suponer que el tema no entrará en la evaluación bimestral.",
                    "D) Copiar la tarea de otro compañero sin repasar."
                ],
                "respuesta_correcta": "A",
                "explicacion": f"Dominar los conceptos clave de \"{clean_t}\" es el primer paso para obtener la máxima nota en tu prueba escolar.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 2,
                "pregunta": f"¿Cómo se relaciona el tema escolar \"{clean_t}\" con lo aprendido en las clases anteriores?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Complementa y amplía los conocimientos de la materia, conectando la teoría con ejercicios prácticos del libro.",
                    "B) Es un tema que elimina todo lo que se estudió en el trimestre anterior.",
                    "C) No tiene relación con ninguna materia del colegio.",
                    "D) Solo sirve para llenar espacio en el cuaderno."
                ],
                "respuesta_correcta": "A",
                "explicacion": "El aprendizaje escolar es continuo: cada lección explicada por el profesor sienta las bases para las siguientes unidades del año lectivo.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 3,
                "pregunta": f"Al resolver un ejercicio práctico sobre \"{clean_t}\" en el aula, ¿cuál es el procedimiento escolar recomendado?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Leer atentamente la consigna, identificar los datos del enunciado, aplicar el método del profesor y revisar la respuesta final.",
                    "B) Responder al azar sin leer el problema completo.",
                    "C) Empezar a escribir de inmediato sin saber qué se está pidiendo.",
                    "D) Dejar la hoja en blanco ante la primera duda."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Hábito de estudio escolar: leer con atención el enunciado y ordenar los datos antes de resolver asegura un examen exitoso.",
                "dificultad": "INTERMEDIO",
                "puntos": 20
            },
            {
                "id": 4,
                "pregunta": f"¿Cuál de las siguientes afirmaciones sobre \"{clean_t}\" es verdadera según las explicaciones docentes?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Su estudio permite desarrollar el razonamiento analítico y habilidades útiles para la vida diaria y escolar.",
                    "B) Es un conocimiento secreto que solo los científicos pueden entender.",
                    "C) No tiene ninguna utilidad práctica para los estudiantes.",
                    "D) Será eliminado de todos los colegios del país."
                ],
                "respuesta_correcta": "A",
                "explicacion": "Todas las materias del currículo escolar buscan formar estudiantes con pensamiento crítico y capacidades prácticas.",
                "dificultad": "FACIL",
                "puntos": 20
            },
            {
                "id": 5,
                "pregunta": f"Para prepararte con éxito hacia la prueba del tema \"{clean_t}\", ¿cuál es la mejor estrategia de estudio escolar?",
                "tipo": "OPCION_MULTIPLE",
                "opciones": [
                    "A) Practicar con los simuladores interactivos, repasar los apuntes del cuaderno y aclarar dudas con el docente con anticipación.",
                    "B) Desvelarse la noche anterior estudiando sin descansar.",
                    "C) Confiar en la suerte sin haber leído el libro guía.",
                    "D) Estudiar solamente cinco minutos antes de la campana de entrada."
                ],
                "respuesta_correcta": "A",
                "explicacion": "La práctica continua con simuladores didácticos refuerza la memoria y te permite llegar con total tranquilidad al examen de colegio.",
                "dificultad": "FACIL",
                "puntos": 20
            }
        ]

    selected_preguntas = preguntas[:min(cantidad, len(preguntas))]
    pts_each = 100 // len(selected_preguntas) if selected_preguntas else 20
    for p in selected_preguntas:
        p['puntos'] = pts_each

    return {
        "titulo": f"Simulador de Examen: {clean_t}",
        "descripcion": f"Batería didáctica de ejercicios escolares para estudiantes de secundaria sobre \"{clean_t}\" en la materia de {materia_nombre}.",
        "tiempo_limite_minutos": max(10, len(selected_preguntas) * 3),
        "preguntas": selected_preguntas
    }


def evaluate_student_answers(preguntas, respuestas_estudiante, tiempo_empleado=0):
    total_preguntas = len(preguntas)
    aciertos = 0
    puntaje_total = 0.0
    revision = []

    for p in preguntas:
        pid = str(p.get('id'))
        resp_correcta = str(p.get('respuesta_correcta', '')).strip().upper()
        letra_correcta = resp_correcta[0] if resp_correcta else 'A'

        resp_alumno = str(respuestas_estudiante.get(pid, '')).strip().upper()
        letra_alumno = resp_alumno[0] if resp_alumno else ''

        es_correcta = (letra_alumno == letra_correcta) and (letra_alumno != '')
        pts_pregunta = p.get('puntos', 20)

        if es_correcta:
            aciertos += 1
            puntaje_total += pts_pregunta

        revision.append({
            'pregunta_id': p.get('id'),
            'pregunta': p.get('pregunta'),
            'respuesta_alumno': resp_alumno,
            'respuesta_correcta': resp_correcta,
            'letra_correcta': letra_correcta,
            'letra_alumno': letra_alumno,
            'es_correcta': es_correcta,
            'puntos_ganados': pts_pregunta if es_correcta else 0,
            'puntos_posibles': pts_pregunta,
            'explicacion': p.get('explicacion', ''),
            'opciones': p.get('opciones', []),
        })

    pct = round((aciertos / total_preguntas * 100), 1) if total_preguntas > 0 else 0.0
    aprobado = pct >= 51.0

    if pct >= 90:
        feedback = f"🌟 ¡Excelente Rendimiento Escolar! Obtuviste {aciertos} de {total_preguntas} aciertos ({pct}%). Demuestras que estudiaste muy bien la lección del profesor. Estás más que listo para sacar la máxima nota en tu examen de colegio."
    elif pct >= 70:
        feedback = f"👏 ¡Muy buen trabajo! Obtuviste {aciertos} de {total_preguntas} ({pct}%). Tienes un buen entendimiento del tema. Revisa abajo los ejercicios donde tuviste dudas para asegurar un 100% en la prueba."
    elif pct >= 51:
        feedback = f"⚠️ Aprobado raspando: {aciertos} de {total_preguntas} ({pct}%). Pasaste con el puntaje mínimo de colegio (51 pts), pero te sugerimos leer las explicaciones de abajo y hacer otro intento de práctica antes del examen formal."
    else:
        feedback = f"📚 ¡A reforzar la lección! Obtuviste {aciertos} de {total_preguntas} ({pct}%). No te preocupes, este simulador escolar está hecho exactamente para que aprendas de tus fallos antes del examen. Lee la solución paso a paso de cada ejercicio y vuelve a intentarlo."

    return {
        'puntaje': pct,
        'total_preguntas': total_preguntas,
        'respuestas_correctas': aciertos,
        'respuestas_incorrectas': total_preguntas - aciertos,
        'aprobado': aprobado,
        'retroalimentacion_ia': feedback,
        'revision': revision,
        'tiempo_empleado_segundos': tiempo_empleado
    }
