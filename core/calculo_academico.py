from datetime import datetime, time as dt_time
from django.utils import timezone
from django.utils.dateparse import parse_datetime, parse_date
from django.db import transaction
from django.db.models import Q
from .models import (
    Usuario, Docente, Estudiante, Curso, Materia, Espacio,
    Tarea, Entrega, Calificacion, Retroalimentacion, VersionEntrega,
    HistorialCalificacion, ProgresoAcademico, BoletinTrimestral,
    BoletinVersion, EstudianteCurso, IntentoPracticaEstudiante,
    PracticaTema, Notificacion
)


def parse_fecha_limite_flexible(raw_fecha, default_today=False):
    """Convierte cadenas YYYY-MM-DD o ISO/datetime-local en datetime aware."""
    tz = timezone.get_current_timezone()
    if not raw_fecha:
        if not default_today:
            return None
        hoy = timezone.localdate()
        return timezone.make_aware(datetime.combine(hoy, dt_time(23, 59, 59)), tz)

    if isinstance(raw_fecha, datetime):
        return timezone.make_aware(raw_fecha, tz) if timezone.is_naive(raw_fecha) else raw_fecha

    raw_str = str(raw_fecha).strip()
    dt = parse_datetime(raw_str)
    if dt is not None:
        return timezone.make_aware(dt, tz) if timezone.is_naive(dt) else dt

    d = parse_date(raw_str[:10])
    if d is not None:
        return timezone.make_aware(datetime.combine(d, dt_time(23, 59, 59)), tz)

    raise ValueError('Formato de fecha inválido. Use YYYY-MM-DD o YYYY-MM-DDTHH:MM.')


def coerce_trimestre(raw_trim):
    """Normaliza valores de trimestre ('1', '2', '3') o devuelve '' si no viene definido."""
    if raw_trim is None:
        return ''
    val = str(raw_trim).strip().lower()
    if val in ('1', '1er', '1ro', 't1', 'trimestre 1', '1er trimestre'):
        return '1'
    if val in ('2', '2do', 't2', 'trimestre 2', '2do trimestre'):
        return '2'
    if val in ('3', '3er', 't3', 'trimestre 3', '3er trimestre'):
        return '3'
    return ''


def determinar_trimestre(fecha=None, tarea=None):
    """
    Determina el trimestre escolar (1, 2, 3):
    - Prioriza el campo explícito tarea.trimestre ('1', '2', '3') cuando existe.
    - Caso contrario calcula por mes de la fecha o fecha de la tarea:
      - 1er Trimestre: Meses 1 a 5 (Enero - Mayo)
      - 2do Trimestre: Meses 6 a 8 (Junio - Agosto)
      - 3er Trimestre: Meses 9 a 12 (Septiembre - Diciembre)
    """
    if tarea is not None:
        explicit = coerce_trimestre(getattr(tarea, 'trimestre', ''))
        if explicit:
            return explicit
        if not fecha:
            fecha = getattr(tarea, 'fecha_limite', None) or getattr(tarea, 'fecha_publicacion', None)

    if not fecha:
        fecha = timezone.now()
    m = fecha.month
    if 1 <= m <= 5:
        return '1'
    elif 6 <= m <= 8:
        return '2'
    return '3'


def _docente_tiene_acceso_tarea(docente, tarea):
    if tarea.docente_id == docente.id:
        return True
    if tarea.espacio:
        if tarea.espacio.docente_id == docente.id:
            return True
        if tarea.espacio.materia and tarea.espacio.materia.docente_id == docente.id:
            return True
        if not tarea.espacio.materia and tarea.espacio.curso and _docente_tiene_acceso_curso(docente, tarea.espacio.curso):
            return True
    return False


def _docente_tiene_acceso_espacio(docente, espacio):
    if espacio.docente_id == docente.id:
        return True
    if espacio.materia and espacio.materia.docente_id == docente.id:
        return True
    if not espacio.materia and espacio.curso and _docente_tiene_acceso_curso(docente, espacio.curso):
        return True
    return False


def _docente_tiene_acceso_curso(docente, curso):
    return (
        Materia.objects.filter(curso=curso, docente=docente).exists()
        or Espacio.objects.filter(curso=curso, docente=docente).exists()
    )


def _docente_tiene_acceso_estudiante(docente, estudiante, espacio=None):
    if espacio is not None:
        if espacio.id in estudiante.get_espacios_ids():
            return True
        if Entrega.objects.filter(tarea__espacio=espacio, estudiante=estudiante).exists():
            return True
        if espacio.curso_id and estudiante.cursos_inscritos.filter(curso_id=espacio.curso_id, estado='ACTIVO').exists():
            return True
        if espacio.materia and espacio.materia.curso_id and estudiante.cursos_inscritos.filter(curso_id=espacio.materia.curso_id, estado='ACTIVO').exists():
            return True
        return False

    cursos_docente = Curso.objects.filter(
        Q(materias__docente=docente) | Q(espacios__docente=docente)
    ).distinct()
    if estudiante.cursos_inscritos.filter(curso__in=cursos_docente, estado='ACTIVO').exists():
        return True
    if estudiante.espacios_inscritos.filter(
        Q(espacio__docente=docente) | Q(espacio__materia__docente=docente)
    ).exists():
        return True
    if Entrega.objects.filter(
        Q(tarea__docente=docente) | Q(tarea__espacio__docente=docente) | Q(tarea__espacio__materia__docente=docente),
        estudiante=estudiante
    ).exists():
        return True
    return False


def verificar_permiso_docente(user, tarea=None, entrega=None, materia=None, espacio=None, estudiante=None, curso=None):
    """
    Valida estrictamente que el docente tenga asignada la tarea, entrega, materia,
    espacio, curso y/o estudiante correspondiente.
    Retorna (autorizado: bool, mensaje_error: str).
    """
    if isinstance(user, Docente):
        user = user.usuario

    if not user or not user.is_authenticated:
        return False, "Usuario no autenticado."

    if user.is_superuser:
        return True, ""

    if user.rol != 'DOCENTE' or not hasattr(user, 'perfil_docente'):
        return False, "Acceso restringido únicamente a personal docente."

    docente = user.perfil_docente
    espacio_explicito = espacio is not None

    if entrega and not tarea:
        tarea = entrega.tarea
    if entrega and not estudiante:
        estudiante = entrega.estudiante

    if tarea:
        if not _docente_tiene_acceso_tarea(docente, tarea):
            return False, "No tienes autorización para calificar o modificar actividades de esta asignatura."
        if espacio is None:
            espacio = tarea.espacio

    if materia:
        tiene_materia = (
            materia.docente_id == docente.id
            or Espacio.objects.filter(materia=materia, docente=docente).exists()
        )
        if not tiene_materia:
            return False, "No tienes asignada esta materia."

    if espacio_explicito and espacio:
        if not _docente_tiene_acceso_espacio(docente, espacio):
            return False, "No tienes acceso a este espacio académico."

    if curso:
        if not _docente_tiene_acceso_curso(docente, curso):
            return False, "No tienes asignado este curso académico."

    if estudiante:
        if not _docente_tiene_acceso_estudiante(docente, estudiante, espacio=espacio if (tarea or espacio) else None):
            return False, "El estudiante no pertenece a ninguna de tus asignaturas o cursos asignados."

    return True, ""


def calcular_resumen_academico_estudiante(estudiante, trimestre='all', incluir_practicas_disponibles=False):
    """
    Calcula el desglose completo y centralizado de calificaciones de un estudiante:
    - Notas por tarea escolar, prácticas, evaluaciones IA y exámenes
    - Promedio por asignatura y por categoría
    - Promedio trimestral / general
    Respeta exactamente las fórmulas y escala (0-100) existentes en EduSmart.
    """
    now = timezone.now()
    espacios_ids = estudiante.get_espacios_ids()
    espacios = Espacio.objects.filter(id__in=espacios_ids).select_related(
        'materia', 'docente__usuario', 'curso'
    ).order_by('materia__nombre', 'nombre')

    def in_trim(fecha, tarea=None):
        if str(trimestre).lower() in ['all', 'anual']:
            return True
        if tarea is None and not fecha:
            return True
        return determinar_trimestre(fecha, tarea=tarea) == str(trimestre)

    materias_resumen = []
    todas_las_notas = []

    for esp in espacios:
        mat = esp.materia
        mat_nombre = mat.nombre if mat else esp.nombre
        doc_nombre = esp.docente.usuario.nombre_completo if esp.docente else 'Docente'

        tareas_qs = Tarea.objects.filter(espacio=esp, estado='PUBLICADA').order_by('fecha_limite')

        tareas_list = []
        practicas_list = []
        examenes_list = []
        actividades_list = []

        notas_tareas = []
        notas_practicas = []
        notas_examenes = []
        notas_ia = []
        notas_materia = []

        for t in tareas_qs:
            f_ref = t.fecha_limite or t.fecha_publicacion
            if not in_trim(f_ref, tarea=t):
                continue

            entrega = Entrega.objects.filter(tarea=t, estudiante=estudiante).select_related(
                'calificacion', 'calificacion__retroalimentacion'
            ).first()
            cal = getattr(entrega, 'calificacion', None) if entrega else None
            retro = getattr(cal, 'retroalimentacion', None) if cal else None

            titulo_lower = t.titulo.lower()
            is_examen = any(k in titulo_lower for k in ['examen', 'parcial', 'evaluación', 'evaluacion', 'prueba'])
            is_practica = not is_examen and any(k in titulo_lower for k in ['práctica', 'practica', 'taller', 'laboratorio', 'guía', 'guia'])
            tipo_actividad = 'Examen' if is_examen else ('Práctica' if is_practica else 'Tarea')

            if cal:
                estado = 'CALIFICADO'
                nota = float(cal.nota)
            elif entrega:
                estado = 'EN_REVISION' if entrega.estado == 'EN_REVISION' else 'ENTREGADO'
                nota = None
            elif t.fecha_limite and t.fecha_limite < now:
                estado = 'VENCIDA'
                nota = None
            else:
                estado = 'PENDIENTE'
                nota = None

            retro_comentario = retro.comentario if (retro and retro.comentario) else ''

            item = {
                'id': t.id,
                'entrega_id': entrega.id if entrega else None,
                'calificacion_id': cal.id if cal else None,
                'titulo': t.titulo,
                'tipo': tipo_actividad,
                'estado': estado,
                'nota': nota,
                'puntaje_maximo': t.puntaje_maximo or 100,
                'retroalimentacion': retro_comentario,
                'observaciones_estudiante': entrega.observaciones if entrega else '',
                'fecha_limite': t.fecha_limite.strftime('%d/%m/%Y') if t.fecha_limite else '',
                'fecha_entrega': entrega.fecha_entrega.strftime('%d/%m/%Y') if entrega and entrega.fecha_entrega else '',
                'fecha_calificacion': cal.fecha_calificacion.strftime('%d/%m/%Y %H:%M') if cal and cal.fecha_calificacion else '',
            }
            actividades_list.append(item)

            if is_examen:
                examenes_list.append(item)
                if nota is not None:
                    notas_examenes.append(nota)
                    notas_materia.append(nota)
                    todas_las_notas.append(nota)
            elif is_practica:
                practicas_list.append(item)
                if nota is not None:
                    notas_practicas.append(nota)
                    notas_materia.append(nota)
                    todas_las_notas.append(nota)
            else:
                tareas_list.append(item)
                if nota is not None:
                    notas_tareas.append(nota)
                    notas_materia.append(nota)
                    todas_las_notas.append(nota)

        # Evaluaciones y Simuladores IA
        intentos_ia = IntentoPracticaEstudiante.objects.filter(
            estudiante=estudiante,
            practica__materia=mat
        ).select_related('practica') if mat else IntentoPracticaEstudiante.objects.none()

        evaluaciones_ia_list = []
        if incluir_practicas_disponibles and mat:
            practicas_disponibles = PracticaTema.objects.filter(materia=mat, activo=True)
            for p in practicas_disponibles:
                it = intentos_ia.filter(practica=p).order_by('-puntaje_obtenido', '-fecha_intento').first()
                fecha_ia = it.fecha_intento if it else p.fecha_creacion
                if not in_trim(fecha_ia):
                    continue
                if it:
                    nota_ia = float(it.puntaje_obtenido)
                    notas_ia.append(nota_ia)
                    notas_materia.append(nota_ia)
                    todas_las_notas.append(nota_ia)
                    evaluaciones_ia_list.append({
                        'id': p.id,
                        'titulo': p.titulo,
                        'estado': 'COMPLETADO',
                        'nota': nota_ia,
                        'aciertos': f"{it.respuestas_correctas}/{it.total_preguntas}",
                        'retroalimentacion': it.retroalimentacion_ia,
                        'fecha': it.fecha_intento.strftime('%d/%m/%Y') if it.fecha_intento else ''
                    })
                else:
                    evaluaciones_ia_list.append({
                        'id': p.id,
                        'titulo': p.titulo,
                        'estado': 'DISPONIBLE',
                        'nota': None,
                        'aciertos': 'Pendiente',
                        'retroalimentacion': 'Simulador IA disponible para resolver.',
                        'fecha': ''
                    })
        else:
            for it in intentos_ia:
                if not in_trim(it.fecha_intento):
                    continue
                nota_ia = float(it.puntaje_obtenido)
                notas_ia.append(nota_ia)
                notas_materia.append(nota_ia)
                todas_las_notas.append(nota_ia)
                evaluaciones_ia_list.append({
                    'id': it.practica.id,
                    'titulo': it.practica.titulo,
                    'estado': 'COMPLETADO',
                    'nota': nota_ia,
                    'aciertos': f"{it.respuestas_correctas}/{it.total_preguntas}",
                    'retroalimentacion': it.retroalimentacion_ia,
                    'fecha': it.fecha_intento.strftime('%d/%m/%Y')
                })

        prom_tareas = round(sum(notas_tareas) / len(notas_tareas), 1) if notas_tareas else None
        prom_practicas = round(sum(notas_practicas) / len(notas_practicas), 1) if notas_practicas else None
        prom_ia = round(sum(notas_ia) / len(notas_ia), 1) if notas_ia else None
        prom_examenes = round(sum(notas_examenes) / len(notas_examenes), 1) if notas_examenes else None
        promedio_mat = round(sum(notas_materia) / len(notas_materia), 1) if notas_materia else 0.0

        materias_resumen.append({
            'materia_id': mat.id if mat else esp.id,
            'espacio_id': esp.id,
            'materia': mat_nombre,
            'materia_nombre': mat_nombre,
            'docente': doc_nombre,
            'nota_tareas': prom_tareas if prom_tareas is not None else 0.0,
            'nota_practicas': prom_practicas if prom_practicas is not None else 0.0,
            'nota_evaluaciones_ia': prom_ia if prom_ia is not None else 0.0,
            'nota_examenes': prom_examenes if prom_examenes is not None else 0.0,
            'promedio': promedio_mat,
            'promedio_materia': promedio_mat,
            'total_actividades': len(notas_materia),
            'actividades': actividades_list,
            'tareas': tareas_list,
            'practicas': practicas_list,
            'evaluaciones_ia': evaluaciones_ia_list,
            'evaluaciones': evaluaciones_ia_list,
            'examenes': examenes_list,
        })

    promedio_general = round(sum(todas_las_notas) / len(todas_las_notas), 1) if todas_las_notas else 0.0

    return {
        'trimestre': str(trimestre),
        'materias': materias_resumen,
        'promedio_general': promedio_general,
        'total_materias': len(materias_resumen),
        'total_calificaciones': len(todas_las_notas),
    }


@transaction.atomic
def recalcular_todo_estudiante(estudiante, tarea=None, nota_anterior=None, nota_nueva=None,
                               docente=None, usuario=None, motivo='', calificacion_obj=None,
                               observacion_modificada=False, es_edicion=False):
    """
    Sincronización integral y automática en cascada:
    1. Registra auditoría inmutable en HistorialCalificacion si se modificó una calificación.
    2. Recalcula ProgresoAcademico del estudiante.
    3. Sincroniza automáticamente los Boletines Trimestrales correspondientes:
       - Si está en BORRADOR o GENERADO: actualiza promedios y datos automáticamente.
       - Si ya fue ENTREGADO (o CORREGIDO): conserva la versión anterior en BoletinVersion
         y actualiza el boletín como CORREGIDO con los valores reales recalculados.
    """
    f_tarea = (tarea.fecha_limite or tarea.fecha_publicacion) if tarea else None
    trim_actual = determinar_trimestre(f_tarea, tarea=tarea)
    hubo_cambio_nota = (
        nota_anterior is not None
        and nota_nueva is not None
        and (float(nota_anterior) != float(nota_nueva) or observacion_modificada or es_edicion)
    )

    # 1. Auditoría inmutable de modificaciones
    if calificacion_obj and hubo_cambio_nota:
        doc_ref = docente or getattr(calificacion_obj, 'docente', None)
        user_ref = usuario or (doc_ref.usuario if doc_ref else None)
        HistorialCalificacion.objects.create(
            calificacion=calificacion_obj,
            estudiante=estudiante,
            docente=doc_ref,
            materia=tarea.espacio.materia if (tarea and tarea.espacio) else None,
            tarea=tarea,
            trimestre=trim_actual,
            nota_anterior=float(nota_anterior),
            nota_nueva=float(nota_nueva),
            motivo=(motivo or 'Actualización de calificación').strip(),
            usuario=user_ref
        )

    # 2. Recalcular ProgresoAcademico del estudiante
    progreso = estudiante.actualizar_progreso()

    # 3. Sincronizar Boletines Trimestrales (trimestre de la tarea y ANUAL)
    trimesters_to_sync = [trim_actual, 'ANUAL']

    for trim in trimesters_to_sync:
        boletines = BoletinTrimestral.objects.filter(
            estudiante=estudiante,
            trimestre=trim
        )
        if not boletines.exists():
            continue

        resumen = calcular_resumen_academico_estudiante(
            estudiante, trimestre=trim if trim != 'ANUAL' else 'all'
        )

        for bol in boletines:
            if bol.estado in ['BORRADOR', 'GENERADO']:
                bol.promedio_general = resumen['promedio_general']
                bol.datos_academicos = resumen
                bol.save(update_fields=['promedio_general', 'datos_academicos', 'fecha_actualizacion'])
            elif bol.estado in ['ENTREGADO', 'CORREGIDO']:
                if hubo_cambio_nota:
                    user_ref = usuario or (docente.usuario if docente else None)
                    BoletinVersion.objects.create(
                        boletin=bol,
                        numero_version=bol.version,
                        estado_en_version=bol.estado,
                        promedio_general=bol.promedio_general,
                        datos_academicos=bol.datos_academicos,
                        motivo_correccion=(motivo or f"Corrección de nota en {tarea.titulo if tarea else 'actividad'}").strip(),
                        modificado_por=user_ref,
                        fecha_version=timezone.now()
                    )
                    bol.version += 1
                    bol.estado = 'CORREGIDO'
                    bol.promedio_general = resumen['promedio_general']
                    bol.datos_academicos = resumen
                    autor_nombre = user_ref.nombre_completo if user_ref else 'Docente'
                    bol.observaciones = (
                        f"Boletín corregido (v{bol.version}) el {timezone.now().strftime('%d/%m/%Y %H:%M')} "
                        f"por {autor_nombre}. Motivo: {motivo or 'Ajuste de calificación'}"
                    )
                    bol.save(update_fields=[
                        'version', 'estado', 'promedio_general',
                        'datos_academicos', 'observaciones', 'fecha_actualizacion'
                    ])

    return progreso


@transaction.atomic
def guardar_o_actualizar_calificacion(
    entrega,
    docente,
    usuario,
    nota,
    retroalimentacion=None,
    motivo='',
    actualizar_retro=False,
    notify=True,
    es_edicion=False
):
    """
    Punto único y atómico para asignar o modificar la calificación de una entrega.
    Garantiza:
    - Cero duplicación de Calificacion (OneToOne con Entrega).
    - Actualización de observaciones/retroalimentación.
    - Historial de cambios inmutable sin duplicados.
    - Recálculo en cascada de promedios, progreso académico y boletines.
    """
    nota_val = float(nota)
    if nota_val < 0 or nota_val > 100:
        raise ValueError('La calificación debe estar en el rango de 0 a 100.')

    calificacion = Calificacion.objects.filter(entrega=entrega).first()
    retro_anterior = ''
    if calificacion:
        nota_anterior = float(calificacion.nota)
        retro_obj_prev = Retroalimentacion.objects.filter(calificacion=calificacion).first()
        retro_anterior = retro_obj_prev.comentario if retro_obj_prev else ''
        calificacion.nota = nota_val
        calificacion.docente = docente
        calificacion.fecha_calificacion = timezone.now()
        calificacion._skip_cascade = True
        calificacion.save()
        created = False
    else:
        nota_anterior = None
        calificacion = Calificacion(
            entrega=entrega,
            nota=nota_val,
            docente=docente,
            fecha_calificacion=timezone.now()
        )
        calificacion._skip_cascade = True
        calificacion.save()
        created = True

    retro_text = retro_anterior
    observacion_modificada = False
    if actualizar_retro or retroalimentacion is not None:
        retro_text = (retroalimentacion or '').strip()
        observacion_modificada = (not created) and (retro_text != retro_anterior)
        if retro_text:
            retro_obj, r_created = Retroalimentacion.objects.get_or_create(
                calificacion=calificacion,
                defaults={'comentario': retro_text}
            )
            if not r_created:
                retro_obj.comentario = retro_text
                retro_obj.fecha = timezone.now()
                retro_obj._skip_notif = True
                retro_obj.save()
        else:
            Retroalimentacion.objects.filter(calificacion=calificacion).delete()

    latest_v = entrega.versiones.order_by('-numero_version').first()
    if latest_v:
        latest_v.nota = nota_val
        latest_v.retroalimentacion = retro_text
        latest_v.estado = 'CALIFICADO'
        latest_v.save(update_fields=['nota', 'retroalimentacion', 'estado'])

    entrega.estado = 'CALIFICADO'
    entrega._skip_progress = True
    entrega.save(update_fields=['estado'])

    progreso = recalcular_todo_estudiante(
        entrega.estudiante,
        tarea=entrega.tarea,
        nota_anterior=nota_anterior,
        nota_nueva=nota_val,
        docente=docente,
        usuario=usuario,
        motivo=motivo or ('Calificación inicial' if created else 'Actualización de calificación'),
        calificacion_obj=calificacion,
        observacion_modificada=observacion_modificada,
        es_edicion=bool(es_edicion and not created)
    )

    if notify:
        try:
            Notificacion.objects.create(
                usuario=entrega.estudiante.usuario,
                tipo='CALIFICADA',
                mensaje=(
                    f"Tu tarea '{entrega.tarea.titulo}' fue calificada con {nota_val}/100."
                    + (f" Observación: '{retro_text}'" if retro_text else "")
                ),
                espacio_id=entrega.tarea.espacio.id,
                tarea_id=entrega.tarea.id
            )
        except Exception:
            pass

    return calificacion, created, nota_anterior, retro_text, progreso
