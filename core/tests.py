import io
from django.test import TestCase, Client
from django.core.exceptions import ValidationError
from django.utils import timezone
from datetime import timedelta
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode
from django.utils.encoding import force_bytes

from core.models import (
    Usuario, Docente, Estudiante, Espacio, MiembroEspacio,
    Tarea, Entrega, Calificacion, Colegio, Curso, Materia,
    HistorialCalificacion, Retroalimentacion, DocenteColegio, EstudianteCurso
)
from core.validators import (
    validate_grade, validate_file_size, validate_file_extension, sanitize_filename
)
from core.pdf_service import generate_student_boletin_pdf, generate_course_gradebook_pdf


class GradeAndFileValidatorTestCase(TestCase):
    """Pruebas de validadores numéricos y de archivos (FASE 2)."""

    def test_grade_valid_range(self):
        # 0 y 100 deben ser válidos
        try:
            validate_grade(0)
            validate_grade(50.5)
            validate_grade(100)
        except ValidationError:
            self.fail("validate_grade lanzó ValidationError en un rango válido [0, 100].")

    def test_grade_invalid_range(self):
        with self.assertRaises(ValidationError):
            validate_grade(-1)
        with self.assertRaises(ValidationError):
            validate_grade(101)
        with self.assertRaises(ValidationError):
            validate_grade("nota_invalida")

    def test_sanitize_filename(self):
        self.assertEqual(sanitize_filename("../../etc/passwd"), "passwd")
        self.assertEqual(sanitize_filename("mi archivo (final).pdf"), "mi_archivo__final_.pdf")


class TaskEnrollmentAndPermissionsTestCase(TestCase):
    """Pruebas de permisos de inscripción y entrega de tareas (FASE 2)."""

    def setUp(self):
        self.client = Client()
        # Crear Docente
        self.user_doc = Usuario.objects.create_user(
            username='docente_test', email='docente@test.edu', password='password123',
            rol='DOCENTE', first_name='Docente', last_name='Prueba'
        )
        self.docente = Docente.objects.create(usuario=self.user_doc, especialidad='Sistemas')

        # Crear Estudiante 1 (inscrito)
        self.user_est1 = Usuario.objects.create_user(
            username='estudiante1', email='est1@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Estudiante', last_name='Uno'
        )
        self.estudiante1 = Estudiante.objects.create(usuario=self.user_est1)

        # Crear Estudiante 2 (no inscrito)
        self.user_est2 = Usuario.objects.create_user(
            username='estudiante2', email='est2@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Estudiante', last_name='Dos'
        )
        self.estudiante2 = Estudiante.objects.create(usuario=self.user_est2)

        # Crear Espacio y Tarea
        self.espacio = Espacio.objects.create(
            nombre='Programación I', docente=self.docente, codigo='PROG101'
        )
        # Inscribir estudiante 1 al espacio
        MiembroEspacio.objects.create(espacio=self.espacio, estudiante=self.estudiante1)

        self.tarea = Tarea.objects.create(
            espacio=self.espacio,
            docente=self.docente,
            titulo='Laboratorio 1',
            descripcion='Resolver ejercicios',
            fecha_limite=timezone.now() + timedelta(days=5),
            puntaje_maximo=100
        )

    def test_unauthorized_student_cannot_submit_task(self):
        """Estudiante no inscrito debe recibir 403 al intentar presentar tarea."""
        self.client.force_login(self.user_est2)
        response = self.client.post(f'/api/tareas/{self.tarea.id}/presentar/', {
            'observaciones': 'Intento de entrega no autorizada'
        }, content_type='application/json')
        self.assertEqual(response.status_code, 403)
        self.assertIn('No estás inscrito', response.json().get('error', ''))

    def test_authorized_student_can_submit_task(self):
        """Estudiante inscrito debe poder presentar la tarea con éxito."""
        self.client.force_login(self.user_est1)
        response = self.client.post(f'/api/tareas/{self.tarea.id}/presentar/', {
            'observaciones': 'Mi entrega oficial',
            'archivo_nombre': 'lab1.pdf'
        }, content_type='application/json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(Entrega.objects.filter(tarea=self.tarea, estudiante=self.estudiante1).exists())


class GradingAndAtomicTransactionsTestCase(TestCase):
    """Pruebas de calificación y transacciones atómicas (FASE 2)."""

    def setUp(self):
        self.client = Client()
        self.user_doc = Usuario.objects.create_user(
            username='docente_calif', email='doc_calif@test.edu', password='password123',
            rol='DOCENTE'
        )
        self.docente = Docente.objects.create(usuario=self.user_doc)

        self.user_est = Usuario.objects.create_user(
            username='est_calif', email='est_calif@test.edu', password='password123',
            rol='ESTUDIANTE'
        )
        self.estudiante = Estudiante.objects.create(usuario=self.user_est)

        self.espacio = Espacio.objects.create(nombre='Algoritmos', docente=self.docente, codigo='ALGO101')
        MiembroEspacio.objects.create(espacio=self.espacio, estudiante=self.estudiante)

        self.tarea = Tarea.objects.create(
            espacio=self.espacio, docente=self.docente, titulo='T1',
            fecha_limite=timezone.now() + timedelta(days=2), puntaje_maximo=100
        )
        self.entrega = Entrega.objects.create(
            tarea=self.tarea, estudiante=self.estudiante, estado='ENTREGADO'
        )

    def test_valid_grade_grading(self):
        self.client.force_login(self.user_doc)
        response = self.client.post(f'/api/entregas/{self.entrega.id}/calificar/', {
            'nota': 95.5,
            'retroalimentacion': 'Excelente trabajo'
        }, content_type='application/json')
        self.assertEqual(response.status_code, 200)
        calif = Calificacion.objects.get(entrega=self.entrega)
        self.assertEqual(calif.nota, 95.5)

    def test_invalid_grade_rejected(self):
        self.client.force_login(self.user_doc)
        # Nota mayor a 100
        response = self.client.post(f'/api/entregas/{self.entrega.id}/calificar/', {
            'nota': 105
        }, content_type='application/json')
        self.assertEqual(response.status_code, 400)

        # Nota negativa
        response = self.client.post(f'/api/entregas/{self.entrega.id}/calificar/', {
            'nota': -5
        }, content_type='application/json')
        self.assertEqual(response.status_code, 400)


class BoletinPDFGenerationTestCase(TestCase):
    """Pruebas de generación y descarga de boletines en PDF (FASE 4)."""

    def setUp(self):
        self.client = Client()
        self.user_doc = Usuario.objects.create_user(
            username='prof_pdf', email='prof_pdf@test.edu', password='password123',
            rol='DOCENTE'
        )
        self.docente = Docente.objects.create(usuario=self.user_doc)

        self.user_est = Usuario.objects.create_user(
            username='alumno_pdf', email='alumno_pdf@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Juan', last_name='Pérez'
        )
        self.estudiante = Estudiante.objects.create(usuario=self.user_est)

        self.colegio = Colegio.objects.create(nombre='Colegio Nacional EduSmart')
        self.curso = Curso.objects.create(colegio=self.colegio, nombre='6to A Secundaria', grado='6to Secundaria', paralelo='A')

    def test_generate_student_boletin_pdf(self):
        pdf_buffer = generate_student_boletin_pdf(self.estudiante)
        content = pdf_buffer.getvalue()
        self.assertTrue(content.startswith(b'%PDF'))
        self.assertGreater(len(content), 1000)

    def test_generate_course_gradebook_pdf(self):
        pdf_buffer = generate_course_gradebook_pdf(self.curso)
        content = pdf_buffer.getvalue()
        self.assertTrue(content.startswith(b'%PDF'))
        self.assertGreater(len(content), 1000)

    def test_student_boletin_endpoint_security(self):
        # Otro estudiante intentando descargar el boletín de alumno_pdf
        user_hacker = Usuario.objects.create_user(
            username='hacker', email='hacker@test.edu', password='password123', rol='ESTUDIANTE'
        )
        Estudiante.objects.create(usuario=user_hacker)
        self.client.force_login(user_hacker)

        response = self.client.get(f'/api/v2/estudiantes/{self.estudiante.id}/boletin-pdf/')
        self.assertEqual(response.status_code, 403)

        # El estudiante legítimo descargando su propio boletín
        self.client.force_login(self.user_est)
        response_ok = self.client.get(f'/api/v2/estudiantes/{self.estudiante.id}/boletin-pdf/')
        self.assertEqual(response_ok.status_code, 200)
        self.assertEqual(response_ok['Content-Type'], 'application/pdf')


class PasswordResetTestCase(TestCase):
    """Pruebas del flujo seguro de recuperación de contraseñas (FASE 4)."""

    def setUp(self):
        self.client = Client()
        self.user = Usuario.objects.create_user(
            username='user_reset', email='user_reset@edusmart.edu', password='oldpassword123'
        )

    def test_password_reset_request_timing_protection(self):
        # Correo existente
        res1 = self.client.post('/api/auth/password-reset-request/', {'email': 'user_reset@edusmart.edu'}, content_type='application/json')
        self.assertEqual(res1.status_code, 200)

        # Correo inexistente (debe responder con mensaje neutral sin revelar existencia)
        res2 = self.client.post('/api/auth/password-reset-request/', {'email': 'noexiste@edusmart.edu'}, content_type='application/json')
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res1.json()['message'], res2.json()['message'])

    def test_password_reset_confirm_successful(self):
        token = default_token_generator.make_token(self.user)
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))

        res = self.client.post('/api/auth/password-reset-confirm/', {
            'uid': uid,
            'token': token,
            'new_password': 'newpassword456'
        }, content_type='application/json')
        self.assertEqual(res.status_code, 200)

        # Verificar que la contraseña cambió
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('newpassword456'))


class SwaggerOpenAPITestCase(TestCase):
    """Pruebas de disponibilidad de la documentación Swagger / OpenAPI (FASE 6)."""

    def setUp(self):
        self.client = Client()

    def test_swagger_endpoints_accessible(self):
        res_schema = self.client.get('/api/schema/')
        self.assertEqual(res_schema.status_code, 200)

        res_docs = self.client.get('/api/docs/')
        self.assertEqual(res_docs.status_code, 200)


class GradeModificationAndHistoryTestCase(TestCase):
    """Pruebas integrales de edición de notas calificadas, reapertura, permisos e historial."""

    def setUp(self):
        self.client = Client()
        self.colegio = Colegio.objects.create(nombre='Colegio Prueba')
        self.curso = Curso.objects.create(
            colegio=self.colegio, nombre='6to A', grado='6to', paralelo='A'
        )

        self.user_doc = Usuario.objects.create_user(
            username='prof_titular', email='prof_titular@test.edu', password='password123',
            rol='DOCENTE', first_name='Juan', last_name='Pérez'
        )
        self.docente = Docente.objects.create(usuario=self.user_doc)

        self.user_otro_doc = Usuario.objects.create_user(
            username='prof_ajeno', email='prof_ajeno@test.edu', password='password123',
            rol='DOCENTE', first_name='Pedro', last_name='Ajeno'
        )
        self.otro_docente = Docente.objects.create(usuario=self.user_otro_doc)

        self.user_est = Usuario.objects.create_user(
            username='alumno_nota', email='alumno_nota@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Carlos', last_name='Gómez'
        )
        self.estudiante = Estudiante.objects.create(usuario=self.user_est)

        self.materia = Materia.objects.create(
            curso=self.curso, docente=self.docente, nombre='Matemáticas'
        )
        self.espacio = Espacio.objects.create(
            nombre='Matemáticas', codigo='MAT6A', docente=self.docente,
            colegio=self.colegio, curso=self.curso, materia=self.materia
        )
        MiembroEspacio.objects.create(espacio=self.espacio, estudiante=self.estudiante)

        self.tarea = Tarea.objects.create(
            espacio=self.espacio, docente=self.docente,
            titulo='Taller de Trigonometría', descripcion='Ejercicios',
            fecha_limite=timezone.now() + timedelta(days=3), puntaje_maximo=100
        )
        self.entrega = Entrega.objects.create(
            tarea=self.tarea, estudiante=self.estudiante, estado='RETROALIMENTADA'
        )
        self.calificacion = Calificacion.objects.create(
            entrega=self.entrega, nota=90.0, docente=self.docente
        )
        Retroalimentacion.objects.create(
            calificacion=self.calificacion, comentario='Buen trabajo inicial'
        )

    def test_patch_editar_calificacion_saves_and_logs_history(self):
        self.client.force_login(self.user_doc)
        motivo_largo = 'Revisión detallada de procedimiento paso a paso. ' * 8
        res = self.client.patch(
            f'/api/calificaciones/{self.calificacion.id}/editar/',
            {
                'nota': 97.5,
                'retroalimentacion': 'Excelente corrección final',
                'motivo': motivo_largo,
            },
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['nota'], 97.5)
        self.assertEqual(body['retroalimentacion'], 'Excelente corrección final')

        self.calificacion.refresh_from_db()
        self.assertEqual(self.calificacion.nota, 97.5)
        self.assertEqual(self.calificacion.retroalimentacion.comentario, 'Excelente corrección final')

        hist = HistorialCalificacion.objects.filter(calificacion=self.calificacion)
        self.assertEqual(hist.count(), 1)
        self.assertEqual(hist.first().nota_anterior, 90.0)
        self.assertEqual(hist.first().nota_nueva, 97.5)

        # Endpoint de historial general y por calificacion_id
        res_h1 = self.client.get(f'/api/calificaciones/{self.calificacion.id}/historial/')
        self.assertEqual(res_h1.status_code, 200)
        self.assertEqual(len(res_h1.json()), 1)

    def test_post_calificar_existing_grade_production_smtp_no_500(self):
        self.client.force_login(self.user_doc)
        with self.settings(
            DEBUG=False,
            EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend',
            EMAIL_HOST_USER='',
            EMAIL_HOST_PASSWORD='',
        ):
            res = self.client.post(
                f'/api/entregas/{self.entrega.id}/calificar/',
                {'nota': 94, 'retroalimentacion': 'Actualizado sin bloqueo SMTP'},
                content_type='application/json',
            )
        self.assertEqual(res.status_code, 200)
        self.calificacion.refresh_from_db()
        self.assertEqual(self.calificacion.nota, 94.0)
        self.assertEqual(Calificacion.objects.filter(entrega=self.entrega).count(), 1)

    def test_reopen_submission_and_permissions(self):
        # Docente ajeno no puede reabrir ni editar
        self.client.force_login(self.user_otro_doc)
        res_forbidden_edit = self.client.patch(
            f'/api/calificaciones/{self.calificacion.id}/editar/',
            {'nota': 50},
            content_type='application/json',
        )
        self.assertEqual(res_forbidden_edit.status_code, 403)

        res_forbidden_reopen = self.client.post(f'/api/entregas/{self.entrega.id}/reabrir/')
        self.assertEqual(res_forbidden_reopen.status_code, 403)

        # Docente titular sí puede reabrir
        self.client.force_login(self.user_doc)
        res_reopen = self.client.post(f'/api/entregas/{self.entrega.id}/reabrir/')
        self.assertEqual(res_reopen.status_code, 200)
        self.entrega.refresh_from_db()
        self.assertEqual(self.entrega.estado, 'EN_REVISION')


class PlanillaExcelDocenteTestCase(TestCase):
    """Pruebas integrales de la Planilla Pedagógica tipo Excel autónoma del docente."""

    def setUp(self):
        self.client = Client()
        self.colegio = Colegio.objects.create(nombre='Colegio Planilla', ciudad='La Paz')
        self.curso = Curso.objects.create(
            colegio=self.colegio, nombre='5to "B"', grado='5to Secundaria', paralelo='B'
        )

        self.user_doc = Usuario.objects.create_user(
            username='prof_excel', email='prof_excel@test.edu', password='password123',
            rol='DOCENTE', first_name='María', last_name='Quispe'
        )
        self.docente = Docente.objects.create(usuario=self.user_doc)
        DocenteColegio.objects.create(docente=self.docente, colegio=self.colegio)

        self.user_otro_doc = Usuario.objects.create_user(
            username='prof_excel_otro', email='prof_excel_otro@test.edu', password='password123',
            rol='DOCENTE', first_name='Luis', last_name='Externo'
        )
        self.otro_docente = Docente.objects.create(usuario=self.user_otro_doc)

        self.user_est1 = Usuario.objects.create_user(
            username='est_excel_1', email='est1@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Ana', last_name='Flores'
        )
        self.est1 = Estudiante.objects.create(usuario=self.user_est1)
        EstudianteCurso.objects.create(estudiante=self.est1, curso=self.curso, codigo_ru='RU-001', estado='ACTIVO')

        self.user_est2 = Usuario.objects.create_user(
            username='est_excel_2', email='est2@test.edu', password='password123',
            rol='ESTUDIANTE', first_name='Carlos', last_name='Gómez'
        )
        self.est2 = Estudiante.objects.create(usuario=self.user_est2)
        EstudianteCurso.objects.create(estudiante=self.est2, curso=self.curso, codigo_ru='RU-002', estado='ACTIVO')

        # Materia sin Espacio inicial para probar creación automática desde la planilla
        self.materia = Materia.objects.create(curso=self.curso, docente=self.docente, nombre='Física')

    def test_lista_excel_shows_students_before_espacio_and_create_column_flow(self):
        self.client.force_login(self.user_doc)
        res = self.client.get('/api/v2/docente/lista-excel/')
        self.assertEqual(res.status_code, 200)
        mat_data = res.json()['colegios'][0]['cursos'][0]['materias'][0]
        self.assertEqual(mat_data['materia_id'], self.materia.id)
        self.assertEqual(len(mat_data['estudiantes']), 2)
        self.assertEqual(mat_data['tareas'], [])

        # Crear columna con fecha pasada e inicialización en 'presento'
        res_col = self.client.post(
            '/api/v2/docente/planilla/tarea/',
            {
                'materia_id': self.materia.id,
                'titulo': 'Revisión Cuaderno #1',
                'fecha_limite': '2026-10-15',
                'estado_inicial': 'presento',
            },
            content_type='application/json',
        )
        self.assertEqual(res_col.status_code, 201)
        tarea_id = res_col.json()['tarea']['tarea_id']
        self.assertTrue(Espacio.objects.filter(materia=self.materia).exists())

        # Debe conservar ENTREGADO aunque fecha_limite sea pasada
        e1 = Entrega.objects.get(tarea_id=tarea_id, estudiante=self.est1)
        self.assertEqual(e1.estado, 'ENTREGADO')

        # Marcar est2 como no_presento -> no debe contarse como entregada
        res_np = self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est2.id, 'tarea_id': tarea_id, 'accion': 'no_presento'},
            content_type='application/json',
        )
        self.assertEqual(res_np.status_code, 200)
        est2_res = res_np.json()['resumen_estudiante']
        self.assertEqual(est2_res['tareas_entregadas'], 0)
        self.assertEqual(est2_res['tareas_pendientes'], 1)
        self.assertEqual(est2_res['calificaciones'][0]['estado'], 'VENCIDA')

        # Asignar nota directa a est1 y luego modificarla (genera HistorialCalificacion)
        res_g1 = self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est1.id, 'tarea_id': tarea_id, 'accion': 'calificar', 'nota': 85, 'retroalimentacion': 'Bien resuelto'},
            content_type='application/json',
        )
        self.assertEqual(res_g1.status_code, 200)
        self.assertEqual(res_g1.json()['resumen_estudiante']['promedio'], 85.0)
        self.assertEqual(res_g1.json()['resumen_estudiante']['tareas_entregadas'], 1)

        res_g2 = self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est1.id, 'tarea_id': tarea_id, 'accion': 'calificar', 'nota': 95, 'motivo': 'Punto extra'},
            content_type='application/json',
        )
        self.assertEqual(res_g2.status_code, 200)
        self.assertEqual(res_g2.json()['resumen_estudiante']['promedio'], 95.0)
        self.assertEqual(HistorialCalificacion.objects.filter(estudiante=self.est1, tarea_id=tarea_id).count(), 1)

        # Operación en lote para poner 60 a est2
        res_lote = self.client.post(
            '/api/v2/docente/planilla/lote/',
            {
                'tarea_id': tarea_id,
                'items': [{'estudiante_id': self.est2.id, 'accion': 'calificar', 'nota': 60}],
                'motivo': 'Regularización en lote',
            },
            content_type='application/json',
        )
        self.assertEqual(res_lote.status_code, 200)
        self.assertEqual(res_lote.json()['procesados'], 1)

        # Renombrar columna
        res_patch = self.client.patch(
            f'/api/v2/docente/planilla/tarea/{tarea_id}/',
            {'titulo': 'Cuaderno Unidad 1'},
            content_type='application/json',
        )
        self.assertEqual(res_patch.status_code, 200)
        self.assertEqual(res_patch.json()['tarea']['titulo'], 'Cuaderno Unidad 1')

        # Limpiar celda de est1 sin archivo elimina la entrega
        res_clean = self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est1.id, 'tarea_id': tarea_id, 'accion': 'limpiar'},
            content_type='application/json',
        )
        self.assertEqual(res_clean.status_code, 200)
        self.assertIsNone(res_clean.json()['resumen_estudiante']['promedio'])
        self.assertFalse(Entrega.objects.filter(tarea_id=tarea_id, estudiante=self.est1).exists())

        # Eliminar columna completa
        res_del = self.client.delete(f'/api/v2/docente/planilla/tarea/{tarea_id}/')
        self.assertEqual(res_del.status_code, 200)
        self.assertFalse(Tarea.objects.filter(id=tarea_id).exists())

    def test_planilla_permissions_reject_other_teacher_and_student(self):
        self.client.force_login(self.user_doc)
        res_col = self.client.post(
            '/api/v2/docente/planilla/tarea/',
            {'materia_id': self.materia.id, 'titulo': 'Taller Protegido'},
            content_type='application/json',
        )
        self.assertEqual(res_col.status_code, 201)
        tarea_id = res_col.json()['tarea']['tarea_id']

        for unauthorized in (self.user_otro_doc, self.user_est1):
            self.client.force_login(unauthorized)
            self.assertEqual(
                self.client.post(
                    '/api/v2/docente/planilla/tarea/',
                    {'materia_id': self.materia.id, 'titulo': 'No autorizado'},
                    content_type='application/json',
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    '/api/v2/docente/planilla/celda/',
                    {'estudiante_id': self.est1.id, 'tarea_id': tarea_id, 'accion': 'calificar', 'nota': 100},
                    content_type='application/json',
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    '/api/v2/docente/planilla/lote/',
                    {'tarea_id': tarea_id, 'items': [{'estudiante_id': self.est1.id, 'accion': 'presento'}]},
                    content_type='application/json',
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.delete(f'/api/v2/docente/planilla/tarea/{tarea_id}/').status_code,
                403,
            )

    def test_external_task_creation_auto_generates_excel_column_and_cells(self):
        self.client.force_login(self.user_doc)
        espacio = Espacio.objects.create(
            nombre='Física 5to B',
            codigo='FIS5B',
            docente=self.docente,
            colegio=self.colegio,
            curso=self.curso,
            materia=self.materia,
        )
        MiembroEspacio.objects.create(espacio=espacio, estudiante=self.est1)
        MiembroEspacio.objects.create(espacio=espacio, estudiante=self.est2)

        fecha_str = (timezone.now() + timedelta(days=5)).isoformat()
        res_t = self.client.post(
            '/api/tareas/',
            {
                'espacio_id': espacio.id,
                'titulo': 'Laboratorio Óptica',
                'descripcion': 'Práctica guiada',
                'fecha_limite': fecha_str,
                'puntaje_maximo': 100,
            },
            content_type='application/json',
        )
        self.assertEqual(res_t.status_code, 201)
        new_id = res_t.json()['tarea']['id']

        res_excel = self.client.get('/api/v2/docente/lista-excel/')
        self.assertEqual(res_excel.status_code, 200)
        mat_data = res_excel.json()['colegios'][0]['cursos'][0]['materias'][0]
        self.assertIn(new_id, [t['tarea_id'] for t in mat_data['tareas']])
        for est_row in mat_data['estudiantes']:
            cell_ids = [c['tarea_id'] for c in est_row['calificaciones']]
            self.assertIn(new_id, cell_ids)

    def test_create_and_edit_tasks_by_explicit_trimestre(self):
        self.client.force_login(self.user_doc)

        # 1. Crear columna en 1er Trimestre aunque la fecha sea diciembre
        res_t1 = self.client.post(
            '/api/v2/docente/planilla/tarea/',
            {
                'materia_id': self.materia.id,
                'titulo': 'Práctica Trimestre 1',
                'fecha_limite': '2026-12-01',
                'trimestre': '1',
            },
            content_type='application/json',
        )
        self.assertEqual(res_t1.status_code, 201)
        self.assertEqual(res_t1.json()['tarea']['trimestre'], '1')
        t1_id = res_t1.json()['tarea']['tarea_id']
        espacio_id = res_t1.json()['espacio_id']

        # 2. Crear tarea en 2do Trimestre vía /api/tareas/ también con fecha de diciembre
        res_t2 = self.client.post(
            '/api/tareas/',
            {
                'espacio_id': espacio_id,
                'titulo': 'Examen Trimestre 2',
                'fecha_limite': '2026-12-01T18:00',
                'trimestre': '2',
            },
            content_type='application/json',
        )
        self.assertEqual(res_t2.status_code, 201)
        self.assertEqual(res_t2.json()['tarea']['trimestre'], '2')
        t2_id = res_t2.json()['tarea']['id']

        # 3. Calificar ambas para est1 y verificar separación exacta en boletines trimestrales
        self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est1.id, 'tarea_id': t1_id, 'accion': 'calificar', 'nota': 80},
            content_type='application/json',
        )
        self.client.post(
            '/api/v2/docente/planilla/celda/',
            {'estudiante_id': self.est1.id, 'tarea_id': t2_id, 'accion': 'calificar', 'nota': 92},
            content_type='application/json',
        )

        bol1 = self.client.get(f'/api/docente/boletines/?estudiante_id={self.est1.id}&trimestre=1').json()
        bol2 = self.client.get(f'/api/docente/boletines/?estudiante_id={self.est1.id}&trimestre=2').json()
        self.assertEqual(bol1['promedio_general'], 80.0)
        self.assertEqual(bol2['promedio_general'], 92.0)

        # 4. Reasignar tarea 2 al 3er Trimestre desde la planilla y confirmar recálculo
        res_patch = self.client.patch(
            f'/api/v2/docente/planilla/tarea/{t2_id}/',
            {'trimestre': '3'},
            content_type='application/json',
        )
        self.assertEqual(res_patch.status_code, 200)
        self.assertEqual(res_patch.json()['tarea']['trimestre'], '3')

        bol2_after = self.client.get(f'/api/docente/boletines/?estudiante_id={self.est1.id}&trimestre=2').json()
        bol3_after = self.client.get(f'/api/docente/boletines/?estudiante_id={self.est1.id}&trimestre=3').json()
        self.assertEqual(bol2_after['promedio_general'], 0.0)
        self.assertEqual(bol3_after['promedio_general'], 92.0)


class AIDocumentQuizGenerationTestCase(TestCase):
    """Pruebas E2E de subida de documentos (Docx/Txt), generación IA y visibilidad en estudiante."""

    def setUp(self):
        self.client = Client()
        self.colegio = Colegio.objects.create(nombre='Colegio Test IA', ciudad='La Paz')
        self.curso = Curso.objects.create(
            colegio=self.colegio, nombre='6to "A"', grado='6to Secundaria', paralelo='A'
        )

        self.user_doc = Usuario.objects.create_user(
            username='doc_ia_test',
            email='doc_ia@test.edu',
            password='Password123!',
            first_name='Prof.',
            last_name='Biología',
            rol='DOCENTE',
        )
        self.docente = Docente.objects.create(usuario=self.user_doc)
        DocenteColegio.objects.create(docente=self.docente, colegio=self.colegio)

        self.materia = Materia.objects.create(
            nombre='Biología',
            curso=self.curso,
            docente=self.docente,
            activa=True,
        )

        self.user_est = Usuario.objects.create_user(
            username='est_ia_test',
            email='est_ia@test.edu',
            password='Password123!',
            first_name='Estudiante',
            last_name='Prueba',
            rol='ESTUDIANTE',
        )
        self.est = Estudiante.objects.create(usuario=self.user_est)
        EstudianteCurso.objects.create(estudiante=self.est, curso=self.curso, codigo_ru='RU-IA-001', estado='ACTIVO')

        self.espacio = Espacio.objects.create(
            nombre='Aula Biología 6to A',
            codigo='BIO-IA-6A',
            docente=self.docente,
            curso=self.curso,
            materia=self.materia,
        )

    def _build_sample_docx_bytes(self):
        from docx import Document
        doc = Document()
        doc.add_heading('La Fotosíntesis y Metabolismo Vegetal', level=1)
        doc.add_paragraph(
            'Clorofila: es el pigmento verde presente en los cloroplastos encargado de absorber '
            'la energía lumínica del sol durante la fase luminosa de la fotosíntesis.'
        )
        doc.add_paragraph(
            'Estomas: son poros microscópicos ubicados en el envés de las hojas que regulan el '
            'intercambio gaseoso de dióxido de carbono y oxígeno con la atmósfera.'
        )
        doc.add_paragraph(
            'Fase luminosa: ocurre en las membranas de los tilacoides donde se produce ATP y NADPH '
            'a partir de la fotólisis del agua liberando oxígeno molecular.'
        )
        doc.add_paragraph(
            'Ciclo de Calvin: se desarrolla en el estroma del cloroplasto y permite fijar el dióxido '
            'de carbono para sintetizar glucosa sin requerir luz solar directa.'
        )
        doc.add_paragraph(
            'Glucosa: es el carbohidrato principal producido al finalizar la fotosíntesis para alimentar '
            'las células vegetales y formar almidón de reserva.'
        )
        buf = io.BytesIO()
        doc.save(buf)
        buf.seek(0)
        return buf.getvalue()

    def test_teacher_uploads_docx_generates_quiz_visible_and_playable_for_student(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from core.models import PracticaTema, Notificacion

        self.client.force_login(self.user_doc)
        docx_file = SimpleUploadedFile(
            'tema_fotosintesis.docx',
            self._build_sample_docx_bytes(),
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )

        # Subir Word marcándolo EN_PROGRESO + auto_generar_ia='true'
        res = self.client.post(
            f'/api/v2/materias/{self.materia.id}/temas/',
            {
                'titulo': 'La Fotosíntesis',
                'unidad': 'Unidad 1',
                'descripcion': 'Guía de clase adjunta.',
                'estado': 'EN_PROGRESO',
                'auto_generar_ia': 'true',
                'archivo': docx_file,
            },
        )
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertTrue(body['tiene_practica'])
        self.assertTrue(body['tiene_documento'])
        self.assertFalse(body['archivo_sin_texto'])
        self.assertGreaterEqual(body['practica_total_preguntas'], 5)
        self.assertEqual(body['total_estudiantes'], 1)
        practica_id = body['practica_id']

        # Verificar que las preguntas contienen contenido real del documento subido
        practica = PracticaTema.objects.get(id=practica_id)
        texto_preguntas = ' '.join(
            (q.get('pregunta', '') + ' ' + ' '.join(q.get('opciones', [])))
            for q in practica.preguntas
        ).lower()
        self.assertTrue(
            any(k in texto_preguntas for k in ('clorofila', 'estomas', 'calvin', 'tilacoides', 'glucosa')),
            f"Las preguntas deben basarse en el documento subido; recibido: {texto_preguntas[:300]}",
        )

        # Notificación generada para el estudiante
        self.assertTrue(
            Notificacion.objects.filter(usuario=self.user_est, mensaje__icontains='La Fotosíntesis').exists()
        )

        # Vista previa docente incluye respuesta_correcta y explicacion
        res_teacher_prev = self.client.get(f'/api/v2/practicas/{practica_id}/')
        self.assertEqual(res_teacher_prev.status_code, 200)
        first_q_doc = res_teacher_prev.json()['preguntas'][0]
        self.assertIn('respuesta_correcta', first_q_doc)
        self.assertIn('explicacion', first_q_doc)

        # Rol estudiante: ve el cuestionario en Evaluaciones IA y en Mis Espacios
        self.client.force_login(self.user_est)
        res_est_list = self.client.get('/api/v2/estudiante/practicas/')
        self.assertEqual(res_est_list.status_code, 200)
        est_ids = [p['id'] for p in res_est_list.json()['practicas']]
        self.assertIn(practica_id, est_ids)

        res_esp = self.client.get(f'/api/espacios/{self.espacio.id}/')
        self.assertEqual(res_esp.status_code, 200)
        esp_json = res_esp.json()
        self.assertEqual(len(esp_json['practicas_espacio']), 1)
        self.assertTrue(esp_json['temas_avance'][0]['tiene_practica'])
        self.assertEqual(esp_json['temas_avance'][0]['practica_id'], practica_id)

        # Estudiante obtiene detalle sin respuesta_correcta y envía respuestas
        res_est_det = self.client.get(f'/api/v2/practicas/{practica_id}/')
        self.assertEqual(res_est_det.status_code, 200)
        first_q_est = res_est_det.json()['preguntas'][0]
        self.assertNotIn('respuesta_correcta', first_q_est)

        respuestas = {str(q['id']): q['respuesta_correcta'] for q in practica.preguntas}
        res_sub = self.client.post(
            f'/api/v2/practicas/{practica_id}/enviar/',
            {'respuestas': respuestas, 'tiempo_empleado_segundos': 35},
            content_type='application/json',
        )
        self.assertEqual(res_sub.status_code, 200)
        self.assertEqual(res_sub.json()['puntaje'], 100.0)
        self.assertTrue(res_sub.json()['aprobado'])
        self.assertGreaterEqual(res_sub.json()['notificaciones_eliminadas'], 1)
        self.assertFalse(
            Notificacion.objects.filter(usuario=self.user_est, mensaje__icontains='La Fotosíntesis').exists()
        )

        # Boletín del estudiante refleja automáticamente la nota de Evaluación IA
        res_bol = self.client.get('/api/student/boletin/?trimestre=all')
        self.assertEqual(res_bol.status_code, 200)
        mat_bol = next(m for m in res_bol.json()['materias'] if m['materia'] == 'Biología')
        self.assertEqual(mat_bol['nota_evaluaciones_ia'], 100.0)

        # Planilla Excel del docente muestra apartado Evaluación IA con la nota del estudiante
        self.client.force_login(self.user_doc)
        res_excel = self.client.get('/api/v2/docente/lista-excel/')
        self.assertEqual(res_excel.status_code, 200)
        mat_excel = res_excel.json()['colegios'][0]['cursos'][0]['materias'][0]
        self.assertIn(practica_id, [ev['practica_id'] for ev in mat_excel['evaluaciones_ia']])
        est_row = mat_excel['estudiantes'][0]
        self.assertEqual(est_row['evaluacion_ia_promedio'], 100.0)
        self.assertEqual(est_row['evaluaciones_ia_completadas'], 1)
        self.assertEqual(est_row['evaluaciones_ia'][0]['nota'], 100.0)

    def test_upload_recurso_with_txt_and_miembro_espacio_without_estudiantecurso(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        # Nuevo espacio sin materia enlazada directa y estudiante unido solo vía MiembroEspacio
        user_est2 = Usuario.objects.create_user(
            username='est_esp_ia',
            email='est_esp@test.edu',
            password='Password123!',
            first_name='Estudiante',
            last_name='Aula',
            rol='ESTUDIANTE',
        )
        est2 = Estudiante.objects.create(usuario=user_est2)
        esp2 = Espacio.objects.create(
            nombre='Aula Biología Sin Materia Link',
            codigo='BIO-SL-2',
            docente=self.docente,
            curso=self.curso,
            materia=None,
        )
        MiembroEspacio.objects.create(espacio=esp2, estudiante=est2)

        contenido_txt = (
            "Termodinámica básica.\n\n"
            "Entalpía: es la magnitud termodinámica que expresa el calor intercambiado a presión constante.\n"
            "Entropía: mide el grado de desorden molecular o dispersión energética de un sistema.\n"
            "Primera ley de la termodinámica establece que la energía total del universo se conserva en todo proceso.\n"
            "Segunda ley de la termodinámica indica que los procesos espontáneos incrementan la entropía total.\n"
            "Sistema adiabático: es aquel sistema termodinámico que no intercambia calor con su entorno.\n"
        ).encode('utf-8')

        self.client.force_login(self.user_doc)
        res = self.client.post(
            f'/api/espacios/{esp2.id}/recursos/',
            {
                'titulo': 'Termodinámica Leyes',
                'descripcion': 'Resumen de clase',
                'terminado': 'true',
                'archivo': SimpleUploadedFile('termo.txt', contenido_txt, content_type='text/plain'),
            },
        )
        self.assertEqual(res.status_code, 201)
        data = res.json()
        self.assertTrue(data['practica_generada'])
        self.assertTrue(data['documento_extraido'])
        self.assertGreater(data['documento_chars'], 100)
        self.assertGreaterEqual(data['practica_total_preguntas'], 5)
        practica_id = data['practica_id']

        # Subir nuevo documento directamente al endpoint de regenerar práctica
        tema_id = self.materia.temas.get(titulo='Termodinámica Leyes').id
        nuevo_txt = (
            "Ecuación de gases ideales: relaciona presión, volumen, moles y temperatura absoluta.\n"
            "Presión atmosférica: fuerza ejercida por el peso del aire sobre la superficie terrestre.\n"
            "Temperatura absoluta: escala Kelvin utilizada en todos los cálculos termodinámicos científicos.\n"
            "Proceso isotérmico: transformación física donde la temperatura del gas permanece constante.\n"
            "Proceso isobárico: cambio de estado de un gas realizado manteniendo constante su presión externa.\n"
        ).encode('utf-8')
        res_regen = self.client.post(
            f'/api/v2/temas/{tema_id}/generar-practica/',
            {'archivo': SimpleUploadedFile('gases.txt', nuevo_txt, content_type='text/plain'), 'cantidad': '5'},
        )
        self.assertEqual(res_regen.status_code, 200)
        self.assertEqual(res_regen.json()['practica_id'], practica_id)
        self.assertTrue(res_regen.json()['documento_extraido'])

        # Estudiante miembro de MiembroEspacio (sin EstudianteCurso) ve la práctica
        self.client.force_login(user_est2)
        res_est2 = self.client.get('/api/v2/estudiante/practicas/')
        self.assertEqual(res_est2.status_code, 200)
        self.assertIn(practica_id, [p['id'] for p in res_est2.json()['practicas']])

        res_esp2 = self.client.get(f'/api/espacios/{esp2.id}/')
        self.assertEqual(res_esp2.status_code, 200)
        self.assertIn(practica_id, [p['id'] for p in res_esp2.json()['practicas_espacio']])

    def test_heavy_or_timed_out_pdf_does_not_hang_topic_creation(self):
        import subprocess
        from unittest.mock import patch
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_login(self.user_doc)
        pdf_corrupt = SimpleUploadedFile('34363.pdf', b'%PDF-1.4\ncorrupt', content_type='application/pdf')

        # 1) PDF inválido/escaneado sin texto no bloquea ni rompe el endpoint
        res = self.client.post(
            f'/api/v2/materias/{self.materia.id}/temas/',
            {
                'titulo': 'Tema PDF Sin Texto',
                'unidad': 'Unidad 2',
                'descripcion': 'Contenido de respaldo escolar sobre cinemática.',
                'estado': 'EN_PROGRESO',
                'auto_generar_ia': 'true',
                'archivo': pdf_corrupt,
            },
        )
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertTrue(body['archivo_sin_texto'])
        self.assertTrue(body['tiene_practica'])
        self.assertGreaterEqual(body['practica_total_preguntas'], 5)

        # 2) Simular TimeoutExpired en subproceso PDF: el request responde igual sin colgarse
        pdf_lento = SimpleUploadedFile('pesado.pdf', b'%PDF-1.4\nheavy', content_type='application/pdf')
        with patch('core.ai_practice_service.subprocess.run', side_effect=subprocess.TimeoutExpired(cmd='pypdf', timeout=6)):
            res_to = self.client.post(
                f'/api/v2/materias/{self.materia.id}/temas/',
                {
                    'titulo': 'Tema PDF Pesado',
                    'unidad': 'Unidad 3',
                    'descripcion': 'Resumen de movimiento uniforme.',
                    'estado': 'EN_PROGRESO',
                    'auto_generar_ia': 'true',
                    'archivo': pdf_lento,
                },
            )
        self.assertEqual(res_to.status_code, 201)
        self.assertTrue(res_to.json()['archivo_sin_texto'])
        self.assertTrue(res_to.json()['tiene_practica'])





