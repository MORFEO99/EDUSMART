from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
from django.db.models import Avg, Count, Q
from django.core.validators import MinValueValidator, MaxValueValidator
from django.core.exceptions import ValidationError
from .validators import (
    validate_grade, validate_file_size, validate_file_extension,
    validate_image_size, validate_image_extension
)


class Usuario(AbstractUser):
    ROLES = (('DOCENTE', 'Docente'), ('ESTUDIANTE', 'Estudiante'))
    ESTADOS = (('ACTIVO', 'Activo'), ('INACTIVO', 'Inactivo'))
    rol = models.CharField(max_length=20, choices=ROLES, default='ESTUDIANTE')
    estado = models.CharField(max_length=20, choices=ESTADOS, default='ACTIVO')
    telefono = models.CharField(max_length=30, blank=True)
    avatar_url = models.CharField(max_length=500, blank=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    # Gamificación
    points = models.IntegerField(default=0)
    level = models.IntegerField(default=1)
    coins = models.IntegerField(default=0)

    class Meta:
        db_table = 'usuarios'
        verbose_name = 'Usuario'
        verbose_name_plural = 'Usuarios'

    def __str__(self):
        full = f"{self.first_name} {self.last_name}".strip()
        return full if full else self.username

    @property
    def nombre_completo(self):
        full = f"{self.first_name} {self.last_name}".strip()
        return full if full else self.username


class Docente(models.Model):
    usuario = models.OneToOneField(Usuario, on_delete=models.CASCADE, related_name='perfil_docente')
    especialidad = models.CharField(max_length=150, blank=True, default='Ciencias de la Computacion')
    titulo_academico = models.CharField(max_length=150, default='Profesor Titular')
    biografia = models.TextField(blank=True, default='Docente de materias de computacion.')

    def __str__(self):
        return f"Prof. {self.usuario.nombre_completo}"


class Colegio(models.Model):
    nombre = models.CharField(max_length=200)
    ciudad = models.CharField(max_length=100, blank=True)
    pais = models.CharField(max_length=100, blank=True, default='Bolivia')
    direccion = models.CharField(max_length=300, blank=True)
    telefono = models.CharField(max_length=30, blank=True)
    logo_url = models.CharField(max_length=500, blank=True)
    color = models.CharField(max_length=30, default='#1E3A8A')
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'colegios'
        ordering = ['nombre']

    def __str__(self):
        return self.nombre


class DocenteColegio(models.Model):
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='colegios')
    colegio = models.ForeignKey(Colegio, on_delete=models.CASCADE, related_name='docentes')
    cargo = models.CharField(max_length=100, blank=True, default='Docente')
    fecha_incorporacion = models.DateField(null=True, blank=True)
    activo = models.BooleanField(default=True)

    class Meta:
        db_table = 'docente_colegio'
        unique_together = ('docente', 'colegio')

    def __str__(self):
        return f"{self.docente.usuario.nombre_completo} -> {self.colegio.nombre}"


class Curso(models.Model):
    colegio = models.ForeignKey(Colegio, on_delete=models.CASCADE, related_name='cursos')
    nombre = models.CharField(max_length=100)
    grado = models.CharField(max_length=50)
    paralelo = models.CharField(max_length=10)
    nivel = models.CharField(max_length=100, blank=True)
    anio_lectivo = models.CharField(max_length=20, default='2026-2027')
    activo = models.BooleanField(default=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cursos'
        ordering = ['grado', 'paralelo']
        unique_together = ('colegio', 'grado', 'paralelo', 'anio_lectivo')

    def __str__(self):
        return f"{self.grado} '{self.paralelo}' - {self.colegio.nombre}"

    @property
    def nombre_completo(self):
        return f"{self.grado} \"{self.paralelo}\""

    @property
    def total_estudiantes(self):
        return self.estudiantes.count()


class Materia(models.Model):
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name='materias')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='materias')
    nombre = models.CharField(max_length=150)
    codigo = models.CharField(max_length=30, blank=True)
    descripcion = models.TextField(blank=True)
    horas_semanales = models.IntegerField(default=2)
    color = models.CharField(max_length=30, default='#0284C7')
    activa = models.BooleanField(default=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'materias'
        ordering = ['nombre']

    def __str__(self):
        return f"{self.nombre} ({self.curso})"


class Estudiante(models.Model):
    usuario = models.OneToOneField(Usuario, on_delete=models.CASCADE, related_name='perfil_estudiante')
    carrera_o_area = models.CharField(max_length=150, default='Educación Secundaria')
    biografia = models.TextField(blank=True, default='Estudiante de nivel secundaria.')

    # === Contacto de tutor / padre de familia ===
    nombre_tutor = models.CharField(max_length=200, blank=True,
        help_text='Nombre completo del padre, madre o tutor legal')
    telefono_tutor = models.CharField(max_length=30, blank=True,
        help_text='Número WhatsApp del padre/tutor (formato internacional, ej: 59178901234)')
    relacion_tutor = models.CharField(
        max_length=50, blank=True,
        choices=[('PADRE', 'Padre'), ('MADRE', 'Madre'), ('TUTOR', 'Tutor Legal'), ('OTRO', 'Otro')],
        default='PADRE'
    )

    def __str__(self):
        return f"Est. {self.usuario.nombre_completo}"

    def actualizar_progreso(self):
        progreso, _ = ProgresoAcademico.objects.get_or_create(estudiante=self)
        progreso.recalcular()
        return progreso

    def get_espacios_ids(self):
        directos = set(self.espacios_inscritos.values_list('espacio_id', flat=True))
        cursos_ids = list(self.cursos_inscritos.filter(estado='ACTIVO').values_list('curso_id', flat=True))
        from django.apps import apps
        EspacioModel = apps.get_model('core', 'Espacio')
        de_cursos = set(
            EspacioModel.objects.filter(
                Q(curso_id__in=cursos_ids) | Q(materia__curso_id__in=cursos_ids)
            ).values_list('id', flat=True)
        )
        return list(directos.union(de_cursos))



class EstudianteCurso(models.Model):
    ESTADOS = (('ACTIVO', 'Activo'), ('RETIRADO', 'Retirado'), ('SUSPENDIDO', 'Suspendido'))
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='cursos_inscritos')
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name='estudiantes')
    codigo_ru = models.CharField(max_length=50, blank=True)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='ACTIVO')
    fecha_inscripcion = models.DateField(auto_now_add=True)

    class Meta:
        db_table = 'estudiante_curso'
        unique_together = ('estudiante', 'curso')

    def __str__(self):
        return f"{self.estudiante.usuario.nombre_completo} -> {self.curso}"


class Invitacion(models.Model):
    ESTADOS = (('PENDIENTE', 'Pendiente'), ('ACEPTADA', 'Aceptada'), ('EXPIRADA', 'Expirada'))
    email = models.EmailField()
    nombre_completo = models.CharField(max_length=200)
    codigo_ru = models.CharField(max_length=50, blank=True)
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name='invitaciones', null=True, blank=True)
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='invitaciones')
    codigo_invitacion = models.CharField(max_length=50, unique=True)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='PENDIENTE')
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_expiracion = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'invitaciones'
        ordering = ['-fecha_creacion']

    def __str__(self):
        return f"Inv. {self.email} ({self.estado})"


class InvitacionEspacio(models.Model):
    """Invitacion mediante codigo generado para unirse a un espacio."""
    ESTADOS = (('ACTIVO', 'Activo'), ('DESACTIVADO', 'Desactivado'))
    espacio = models.ForeignKey('Espacio', on_delete=models.CASCADE, related_name='invitaciones_codigo')
    codigo = models.CharField(max_length=20, unique=True)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='ACTIVO')
    creado_por = models.ForeignKey('Docente', on_delete=models.CASCADE)
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_expiracion = models.DateTimeField(null=True, blank=True)
    fecha_actualizacion = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'invitaciones_espacio'

    def __str__(self):
        return f"Codigo {self.codigo} para {self.espacio.nombre}"


class Espacio(models.Model):
    nombre = models.CharField(max_length=150)
    descripcion = models.TextField(blank=True)
    codigo = models.CharField(max_length=20, unique=True)
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='espacios')
    colegio = models.ForeignKey(Colegio, on_delete=models.SET_NULL, null=True, blank=True, related_name='espacios')
    curso = models.ForeignKey(Curso, on_delete=models.SET_NULL, null=True, blank=True, related_name='espacios')
    materia = models.ForeignKey(Materia, on_delete=models.SET_NULL, null=True, blank=True, related_name='espacios')
    color = models.CharField(max_length=30, default='#1E3A8A')
    icono = models.CharField(max_length=50, default='database')
    imagen_url = models.CharField(max_length=500, blank=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'espacios'
        ordering = ['nombre']

    def __str__(self):
        return f"{self.nombre} [{self.codigo}]"

    @property
    def total_estudiantes(self):
        return self.miembros.count()

    @property
    def total_tareas(self):
        return self.tareas.filter(estado='PUBLICADA').count()


class MiembroEspacio(models.Model):
    espacio = models.ForeignKey(Espacio, on_delete=models.CASCADE, related_name='miembros')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='espacios_inscritos')
    fecha_union = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'miembros_espacio'
        unique_together = ('espacio', 'estudiante')
        ordering = ['-fecha_union']

    def __str__(self):
        return f"{self.estudiante.usuario.nombre_completo} en {self.espacio.nombre}"


class Rubrica(models.Model):
    nombre = models.CharField(max_length=200)
    descripcion = models.TextField(blank=True)
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='rubricas')
    puntaje_total = models.IntegerField(default=100, validators=[MinValueValidator(1), MaxValueValidator(100)])
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'rubricas'
        ordering = ['-fecha_creacion']

    def __str__(self):
        return f"Rubrica: {self.nombre}"


class CriterioRubrica(models.Model):
    rubrica = models.ForeignKey(Rubrica, on_delete=models.CASCADE, related_name='criterios')
    nombre = models.CharField(max_length=200)
    descripcion = models.TextField(blank=True)
    puntaje_maximo = models.IntegerField(default=20, validators=[MinValueValidator(1)])
    orden = models.IntegerField(default=0)

    class Meta:
        db_table = 'criterios_rubrica'
        ordering = ['orden']

    def __str__(self):
        return f"{self.nombre} ({self.puntaje_maximo} pts)"


class Tarea(models.Model):
    ESTADOS = (('BORRADOR', 'Borrador'), ('PUBLICADA', 'Publicada'), ('FINALIZADA', 'Finalizada'))
    TRIMESTRES = (('1', '1er Trimestre'), ('2', '2do Trimestre'), ('3', '3er Trimestre'))
    espacio = models.ForeignKey(Espacio, on_delete=models.CASCADE, related_name='tareas')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='tareas')
    rubrica = models.ForeignKey(Rubrica, on_delete=models.SET_NULL, null=True, blank=True, related_name='tareas')
    titulo = models.CharField(max_length=200)
    descripcion = models.TextField()
    indicaciones = models.TextField(blank=True)
    puntaje_maximo = models.IntegerField(default=100, validators=[MinValueValidator(1), MaxValueValidator(100)])
    fecha_publicacion = models.DateTimeField(default=timezone.now)
    fecha_limite = models.DateTimeField()
    trimestre = models.CharField(max_length=10, choices=TRIMESTRES, blank=True, default='')
    estado = models.CharField(max_length=20, choices=ESTADOS, default='PUBLICADA')

    class Meta:
        db_table = 'tareas'
        ordering = ['fecha_limite']

    def __str__(self):
        return f"{self.titulo} ({self.espacio.nombre})"

    def clean(self):
        super().clean()
        if self.fecha_limite and self.fecha_publicacion and self.fecha_limite < self.fecha_publicacion:
            raise ValidationError({'fecha_limite': 'La fecha límite no puede ser anterior a la fecha de publicación.'})

    @property
    def esta_vencida(self):
        return timezone.now() > self.fecha_limite


class Material(models.Model):
    TIPOS = (('PDF', 'PDF'), ('DOCUMENTO', 'Word'), ('PRESENTACION', 'PPT'),
             ('HOJA_CALCULO', 'Excel'), ('ENLACE', 'Enlace'), ('IMAGEN', 'Imagen'), ('ZIP', 'ZIP'))
    tarea = models.ForeignKey(Tarea, on_delete=models.CASCADE, related_name='materiales')
    nombre = models.CharField(max_length=150)
    tipo = models.CharField(max_length=30, choices=TIPOS, default='PDF')
    archivo = models.FileField(upload_to='materiales/', null=True, blank=True, validators=[validate_file_size, validate_file_extension])
    archivo_url = models.CharField(max_length=500, blank=True)
    tamano = models.CharField(max_length=30, default='1.2 MB')

    class Meta:
        db_table = 'materiales'

    def __str__(self):
        return f"{self.nombre} ({self.tipo})"


class Entrega(models.Model):
    ESTADOS = (
        ('ASIGNADA', 'Asignada'),
        ('EN_PROCESO', 'En proceso'),
        ('ENTREGADO', 'Entregada'),
        ('EN_REVISION', 'En revision'),
        ('CALIFICADO', 'Calificada'),
        ('RETROALIMENTADA', 'Retroalimentada'),
        ('DEVUELTA', 'Devuelta para corrección'),
        ('REENTREGADA', 'Reentregada'),
        ('VENCIDA', 'Vencida'),
        ('ATRASADO', 'Atrasado')
    )
    tarea = models.ForeignKey(Tarea, on_delete=models.CASCADE, related_name='entregas')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='entregas')
    fecha_entrega = models.DateTimeField(default=timezone.now)
    archivo = models.FileField(upload_to='entregas/', null=True, blank=True, validators=[validate_file_size, validate_file_extension])
    archivo_url = models.CharField(max_length=500, blank=True)
    archivo_nombre = models.CharField(max_length=255, blank=True)
    archivo_tamano = models.CharField(max_length=30, blank=True, default='1.8 MB')
    observaciones = models.TextField(blank=True)
    estado = models.CharField(max_length=30, choices=ESTADOS, default='ENTREGADO')
    version = models.IntegerField(default=1)

    class Meta:
        db_table = 'entregas'
        unique_together = ('tarea', 'estudiante')
        ordering = ['-fecha_entrega']

    def __str__(self):
        return f"Entrega v{self.version} de {self.estudiante.usuario.nombre_completo} - {self.tarea.titulo}"
    
    def reabrir_para_correccion(self, docente):
        """Permite al docente volver a abrir una entrega ya calificada.
        Cambia el estado a 'EN_REVISION' para reevaluación y corrección de nota.
        """
        from .calculo_academico import verificar_permiso_docente
        permiso_ok, err_msg = verificar_permiso_docente(docente, tarea=self.tarea, entrega=self)
        if not permiso_ok:
            raise PermissionError(err_msg or 'Docente no tiene permiso para reabrir esta entrega')
        tiene_calif = Calificacion.objects.filter(entrega=self).exists()
        if self.estado not in ['CALIFICADO', 'RETROALIMENTADA'] and not tiene_calif:
            raise ValueError('Solo se pueden reabrir entregas ya calificadas')
        self.estado = 'EN_REVISION'
        self._skip_progress = True
        self.save(update_fields=['estado'])
        return self

    def save(self, *args, **kwargs):
        skip_progress = getattr(self, '_skip_progress', False)
        if self.fecha_entrega > self.tarea.fecha_limite and self.estado in ['ENTREGADO', 'EN_PROCESO']:
            self.estado = 'ATRASADO'
        super().save(*args, **kwargs)
        if not skip_progress:
            self.estudiante.actualizar_progreso()


class VersionEntrega(models.Model):
    entrega = models.ForeignKey(Entrega, on_delete=models.CASCADE, related_name='versiones')
    numero_version = models.IntegerField(default=1)
    archivo_url = models.CharField(max_length=500, blank=True)
    archivo_nombre = models.CharField(max_length=255, blank=True)
    archivo_tamano = models.CharField(max_length=30, blank=True, default='1.8 MB')
    comentario = models.TextField(blank=True)
    fecha_envio = models.DateTimeField(default=timezone.now)
    estado = models.CharField(max_length=30, default='ENTREGADO')
    nota = models.FloatField(null=True, blank=True, validators=[validate_grade])
    retroalimentacion = models.TextField(blank=True)

    class Meta:
        db_table = 'versiones_entrega'
        ordering = ['-numero_version']

    def __str__(self):
        return f"v{self.numero_version} de {self.entrega}"


class Calificacion(models.Model):
    entrega = models.OneToOneField(Entrega, on_delete=models.CASCADE, related_name='calificacion')
    nota = models.FloatField(validators=[validate_grade])
    fecha_calificacion = models.DateTimeField(default=timezone.now)
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='calificaciones')

    class Meta:
        db_table = 'calificaciones'
        ordering = ['-fecha_calificacion']

    def __str__(self):
        return f"{self.nota}/100"

    def save(self, *args, **kwargs):
        if getattr(self, '_skip_cascade', False):
            super().save(*args, **kwargs)
            return

        from .calculo_academico import recalcular_todo_estudiante
        nota_anterior = None
        if self.pk:
            try:
                nota_anterior = Calificacion.objects.get(pk=self.pk).nota
            except Calificacion.DoesNotExist:
                pass
        super().save(*args, **kwargs)
        if hasattr(self, 'retroalimentacion'):
            self.entrega.estado = 'RETROALIMENTADA'
        else:
            self.entrega.estado = 'CALIFICADO'
        self.entrega._skip_progress = True
        self.entrega.save(update_fields=['estado'])
        Notificacion.objects.create(
            usuario=self.entrega.estudiante.usuario, tipo='CALIFICADA',
            mensaje=f"Tu tarea '{self.entrega.tarea.titulo}' fue calificada con {self.nota}/100.",
            espacio_id=self.entrega.tarea.espacio.id, tarea_id=self.entrega.tarea.id
        )
        recalcular_todo_estudiante(
            self.entrega.estudiante,
            tarea=self.entrega.tarea,
            nota_anterior=nota_anterior,
            nota_nueva=self.nota,
            docente=self.docente,
            usuario=self.docente.usuario if self.docente else None,
            motivo=getattr(self, '_motivo', '') or 'Actualización de calificación',
            calificacion_obj=self
        )


class HistorialCalificacion(models.Model):
    calificacion = models.ForeignKey(Calificacion, on_delete=models.CASCADE, related_name='historial')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, null=True, blank=True, related_name='historial_calificaciones')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='historial_calificaciones')
    materia = models.ForeignKey(Materia, on_delete=models.SET_NULL, null=True, blank=True, related_name='historial_calificaciones')
    tarea = models.ForeignKey(Tarea, on_delete=models.CASCADE, null=True, blank=True, related_name='historial_calificaciones')
    trimestre = models.CharField(max_length=20, default='1', blank=True)
    nota_anterior = models.FloatField()
    nota_nueva = models.FloatField()
    fecha_cambio = models.DateTimeField(auto_now_add=True)
    motivo = models.TextField(blank=True, default='Actualización de calificación')
    usuario = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True, related_name='modificaciones_calificaciones')

    class Meta:
        db_table = 'historial_calificaciones'
        ordering = ['-fecha_cambio']

    def __str__(self):
        t_tit = self.tarea.titulo if self.tarea else (self.calificacion.entrega.tarea.titulo if self.calificacion else '')
        return f"Cambio {self.nota_anterior}->{self.nota_nueva} ({t_tit})"

    def save(self, *args, **kwargs):
        if not self.estudiante and self.calificacion and hasattr(self.calificacion, 'entrega'):
            self.estudiante = self.calificacion.entrega.estudiante
        if not self.tarea and self.calificacion and hasattr(self.calificacion, 'entrega'):
            self.tarea = self.calificacion.entrega.tarea
        if not self.materia and self.tarea and self.tarea.espacio:
            self.materia = self.tarea.espacio.materia
        if not self.usuario and self.docente:
            self.usuario = self.docente.usuario
        if not self.trimestre and self.tarea:
            if getattr(self.tarea, 'trimestre', '') in ('1', '2', '3'):
                self.trimestre = self.tarea.trimestre
            else:
                f = self.tarea.fecha_limite or self.tarea.fecha_publicacion
                if f:
                    m = f.month
                    self.trimestre = '1' if 1 <= m <= 5 else ('2' if 6 <= m <= 8 else '3')
        super().save(*args, **kwargs)


class BoletinTrimestral(models.Model):
    ESTADOS = (
        ('BORRADOR', 'Borrador'),
        ('GENERADO', 'Generado'),
        ('ENTREGADO', 'Entregado'),
        ('CORREGIDO', 'Corregido'),
    )
    TRIMESTRES = (
        ('1', '1er Trimestre'),
        ('2', '2do Trimestre'),
        ('3', '3er Trimestre'),
        ('ANUAL', 'Promedio Anual'),
    )
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='boletines')
    curso = models.ForeignKey(Curso, on_delete=models.CASCADE, related_name='boletines')
    colegio = models.ForeignKey(Colegio, on_delete=models.CASCADE, related_name='boletines')
    docente_tutor = models.ForeignKey(Docente, on_delete=models.SET_NULL, null=True, blank=True, related_name='boletines_tutor')
    trimestre = models.CharField(max_length=20, choices=TRIMESTRES, default='1')
    gestion = models.CharField(max_length=20, default='2026')
    estado = models.CharField(max_length=20, choices=ESTADOS, default='BORRADOR')
    version = models.IntegerField(default=1)
    promedio_general = models.FloatField(default=0.0)
    datos_academicos = models.JSONField(default=dict, blank=True, help_text='Detalle estructurado de notas y promedios')
    observaciones = models.TextField(blank=True)
    fecha_generacion = models.DateTimeField(default=timezone.now)
    fecha_entrega = models.DateTimeField(null=True, blank=True)
    fecha_actualizacion = models.DateTimeField(auto_now=True)
    generado_por = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True, related_name='boletines_generados')

    class Meta:
        db_table = 'boletines_trimestrales'
        unique_together = ('estudiante', 'trimestre', 'gestion')
        ordering = ['-fecha_actualizacion']

    def __str__(self):
        return f"Boletín T{self.trimestre} {self.gestion} - {self.estudiante.usuario.nombre_completo} [{self.estado}]"


class BoletinVersion(models.Model):
    boletin = models.ForeignKey(BoletinTrimestral, on_delete=models.CASCADE, related_name='versiones')
    numero_version = models.IntegerField(default=1)
    estado_en_version = models.CharField(max_length=20, default='ENTREGADO')
    promedio_general = models.FloatField(default=0.0)
    datos_academicos = models.JSONField(default=dict, blank=True)
    motivo_correccion = models.TextField(blank=True)
    modificado_por = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True, related_name='versiones_boletin')
    fecha_version = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'boletines_versiones'
        ordering = ['-numero_version']

    def __str__(self):
        return f"v{self.numero_version} de {self.boletin}"


class Retroalimentacion(models.Model):
    calificacion = models.OneToOneField(Calificacion, on_delete=models.CASCADE, related_name='retroalimentacion')
    comentario = models.TextField()
    fecha = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'retroalimentaciones'
        ordering = ['-fecha']

    def __str__(self):
        return f"Retro: {self.calificacion.entrega.tarea.titulo}"

    def save(self, *args, **kwargs):
        skip_notif = getattr(self, '_skip_notif', False)
        super().save(*args, **kwargs)
        if not skip_notif:
            self.calificacion.entrega.estado = 'RETROALIMENTADA'
            self.calificacion.entrega._skip_progress = True
            self.calificacion.entrega.save(update_fields=['estado'])
            Notificacion.objects.create(
                usuario=self.calificacion.entrega.estudiante.usuario, tipo='RETROALIMENTACION',
                mensaje=f"Retroalimentacion recibida para '{self.calificacion.entrega.tarea.titulo}'.",
                espacio_id=self.calificacion.entrega.tarea.espacio.id,
                tarea_id=self.calificacion.entrega.tarea.id
            )


class ProgresoAcademico(models.Model):
    estudiante = models.OneToOneField(Estudiante, on_delete=models.CASCADE, related_name='progreso')
    promedio = models.FloatField(default=0.0)
    tareas_entregadas = models.IntegerField(default=0)
    tareas_pendientes = models.IntegerField(default=0)
    tareas_calificadas = models.IntegerField(default=0)
    tareas_vencidas = models.IntegerField(default=0)
    porcentaje_cumplimiento = models.FloatField(default=0.0)

    class Meta:
        db_table = 'progreso_academico'

    def __str__(self):
        return f"Progreso {self.estudiante.usuario.nombre_completo}: {self.porcentaje_cumplimiento}%"

    def recalcular(self):
        espacios_ids = self.estudiante.get_espacios_ids()
        tareas_totales = Tarea.objects.filter(espacio_id__in=espacios_ids, estado='PUBLICADA')
        total_count = tareas_totales.count()
        entregas = Entrega.objects.filter(estudiante=self.estudiante, tarea__in=tareas_totales)
        entregadas_count = entregas.filter(
            Q(estado__in=['ENTREGADO', 'EN_REVISION', 'CALIFICADO', 'RETROALIMENTADA', 'REENTREGADA', 'ATRASADO'])
            | Q(calificacion__isnull=False)
        ).distinct().count()
        calificadas_count = entregas.filter(
            Q(estado__in=['CALIFICADO', 'RETROALIMENTADA']) | Q(calificacion__isnull=False)
        ).distinct().count()
        entregadas_ids = entregas.values_list('tarea_id', flat=True)
        vencidas_count = tareas_totales.exclude(id__in=entregadas_ids).filter(fecha_limite__lt=timezone.now()).count()
        calificaciones = Calificacion.objects.filter(entrega__estudiante=self.estudiante)
        avg_nota = calificaciones.aggregate(Avg('nota'))['nota__avg'] or 0.0
        self.tareas_entregadas = entregadas_count
        self.tareas_calificadas = calificadas_count
        self.tareas_vencidas = vencidas_count
        self.tareas_pendientes = max(0, total_count - entregadas_count)
        self.porcentaje_cumplimiento = round((entregadas_count / total_count * 100.0), 1) if total_count > 0 else 0.0
        self.promedio = round(float(avg_nota), 1)
        self.save()


class Notificacion(models.Model):
    TIPOS = (('NUEVA_TAREA', 'Nueva Tarea'), ('PROXIMA_VENCER', 'Proxima a Vencer'),
             ('VENCIDA', 'Vencida'), ('CALIFICADA', 'Calificada'), ('RETROALIMENTACION', 'Retroalimentacion'),
             ('CORRECCION_SOLICITADA', 'Corrección Solicitada'), ('REENTREGA', 'Reentrega'),
             ('AVISO_NUEVO', 'Nuevo Aviso'), ('INVITACION_ESPACIO', 'Espacio'),
             ('ENTREGA_CONFIRMADA', 'Entrega'), ('INVITACION_COLEGIO', 'Colegio'))
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='notificaciones')
    tipo = models.CharField(max_length=30, choices=TIPOS, default='NUEVA_TAREA')
    mensaje = models.TextField()
    fecha = models.DateTimeField(default=timezone.now)
    leida = models.BooleanField(default=False)
    espacio_id = models.IntegerField(null=True, blank=True)
    tarea_id = models.IntegerField(null=True, blank=True)

    class Meta:
        db_table = 'notificaciones'
        ordering = ['-fecha']

    def __str__(self):
        return f"Notif [{self.tipo}] -> {self.usuario.username}"


class AvisoEspacio(models.Model):
    espacio = models.ForeignKey('Espacio', on_delete=models.CASCADE, related_name='avisos')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='avisos')
    titulo = models.CharField(max_length=200)
    contenido = models.TextField()
    fijado = models.BooleanField(default=False)
    importante = models.BooleanField(default=False)
    fecha_creacion = models.DateTimeField(default=timezone.now)
    fecha_expiracion = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'avisos_espacio'
        ordering = ['-fijado', '-fecha_creacion']

    def __str__(self):
        return f"Aviso: {self.titulo} ({self.espacio.nombre})"


class RecursoEspacio(models.Model):
    TIPOS = (
        ('PDF', 'PDF'),
        ('DOCUMENTO', 'Documento'),
        ('PRESENTACION', 'Presentación'),
        ('ENLACE', 'Enlace'),
        ('VIDEO', 'Video'),
        ('GUIA', 'Guía de Estudio'),
        ('OTRO', 'Otro')
    )
    espacio = models.ForeignKey('Espacio', on_delete=models.CASCADE, related_name='recursos')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='recursos_creados')
    titulo = models.CharField(max_length=200)
    descripcion = models.TextField(blank=True)
    tipo = models.CharField(max_length=30, choices=TIPOS, default='PDF')
    archivo = models.FileField(upload_to='recursos_espacio/', null=True, blank=True, validators=[validate_file_size, validate_file_extension])
    archivo_url = models.CharField(max_length=500, blank=True)
    enlace_url = models.CharField(max_length=500, blank=True)
    tamano = models.CharField(max_length=30, blank=True, default='1.5 MB')
    fecha_subida = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'recursos_espacio'
        ordering = ['-fecha_subida']

    def __str__(self):
        return f"{self.titulo} [{self.tipo}] ({self.espacio.nombre})"


class ExtensionFechaTarea(models.Model):
    tarea = models.ForeignKey('Tarea', on_delete=models.CASCADE, related_name='extensiones')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='extensiones_tarea')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='extensiones_otorgadas')
    nueva_fecha_limite = models.DateTimeField()
    motivo = models.CharField(max_length=255, blank=True)
    fecha_creacion = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'extensiones_tarea'
        unique_together = ('tarea', 'estudiante')

    def __str__(self):
        return f"Extensión {self.estudiante} en {self.tarea.titulo} hasta {self.nueva_fecha_limite}"


class PlantillaTarea(models.Model):
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='plantillas_tarea')
    titulo = models.CharField(max_length=200)
    descripcion = models.TextField()
    indicaciones = models.TextField(blank=True)
    puntaje_maximo = models.IntegerField(default=100, validators=[MinValueValidator(1), MaxValueValidator(100)])
    criterios_json = models.TextField(blank=True, default='[]')
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'plantillas_tarea'
        ordering = ['-fecha_creacion']

    def __str__(self):
        return f"Plantilla: {self.titulo}"

# ==============================================================================
# GAMIFICACIÓN PREMIUM
# ==============================================================================

class Badge(models.Model):
    nombre = models.CharField(max_length=100)
    descripcion = models.TextField()
    icono_url = models.CharField(max_length=500, blank=True)
    puntos_requeridos = models.IntegerField(default=0)
    codigo = models.CharField(max_length=50, unique=True, default='badge')

    class Meta:
        db_table = 'badges'

    def __str__(self):
        return self.nombre

class UserBadge(models.Model):
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='badges')
    badge = models.ForeignKey(Badge, on_delete=models.CASCADE)
    fecha_obtencion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_badges'
        unique_together = ('usuario', 'badge')

class Challenge(models.Model):
    TIPOS = (
        ('TAREAS', 'Entregar Tareas'),
        ('PUNTAJE', 'Obtener Puntaje'),
        ('ASISTENCIA', 'Asistencia'),
        ('GENERAL', 'General'),
    )
    titulo = models.CharField(max_length=150)
    descripcion = models.TextField()
    tipo = models.CharField(max_length=20, choices=TIPOS, default='GENERAL')
    espacio = models.ForeignKey(
        'Espacio', on_delete=models.CASCADE,
        null=True, blank=True, related_name='retos',
        help_text='Si está vacío, el reto es global para todos los estudiantes.'
    )
    creado_por = models.ForeignKey(
        'Docente', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='retos_creados'
    )
    recompensa_puntos = models.IntegerField(default=10)
    recompensa_coins = models.IntegerField(default=5)
    meta = models.IntegerField(default=1, help_text='Número de veces que se debe completar la acción')
    activo = models.BooleanField(default=True)
    fecha_inicio = models.DateTimeField(default=timezone.now)
    fecha_limite = models.DateTimeField(null=True, blank=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'challenges'
        ordering = ['-fecha_creacion']

    def __str__(self):
        if self.espacio:
            return f"{self.titulo} ({self.espacio.nombre})"
        return self.titulo

class UserChallenge(models.Model):
    ESTADOS = (('ACTIVO', 'Activo'), ('COMPLETADO', 'Completado'))
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='retos')
    challenge = models.ForeignKey(Challenge, on_delete=models.CASCADE)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='ACTIVO')
    progreso = models.IntegerField(default=0)
    meta = models.IntegerField(default=1)

    class Meta:
        db_table = 'user_challenges'
        unique_together = ('usuario', 'challenge')

class Event(models.Model):
    nombre = models.CharField(max_length=150)
    multiplicador = models.FloatField(default=1.0)
    fecha_inicio = models.DateTimeField()
    fecha_fin = models.DateTimeField()

    class Meta:
        db_table = 'events'

class CoinTransaction(models.Model):
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='transacciones_coins')
    cantidad = models.IntegerField()
    razon = models.CharField(max_length=200)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'coin_transactions'


# ==============================================================================
# GESTOR DE AVANCE DE TEMAS (Topic Progress Tracker)
# ==============================================================================

class TemaAvance(models.Model):
    """
    Represents a single curricular topic/unit that a teacher tracks as
    covered (or not yet covered) within a specific Materia.
    """
    ESTADOS = (
        ('PENDIENTE', 'Pendiente'),
        ('EN_PROGRESO', 'En Progreso'),
        ('COMPLETADO', 'Completado'),
    )
    materia = models.ForeignKey(
        Materia, on_delete=models.CASCADE, related_name='temas'
    )
    docente = models.ForeignKey(
        Docente, on_delete=models.CASCADE, related_name='temas_avance'
    )
    titulo = models.CharField(max_length=250)
    descripcion = models.TextField(blank=True)
    unidad = models.CharField(max_length=100, blank=True, help_text='Ej: Unidad 1, Bimestre 2')
    orden = models.PositiveIntegerField(default=0)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='PENDIENTE')
    fecha_inicio = models.DateField(null=True, blank=True)
    fecha_fin = models.DateField(null=True, blank=True)
    observaciones = models.TextField(blank=True)
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_actualizacion = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'temas_avance'
        ordering = ['orden', 'fecha_creacion']
        unique_together = ('materia', 'titulo', 'docente')

    def __str__(self):
        return f"[{self.estado}] {self.titulo} - {self.materia.nombre}"


# ==============================================================================
# SEGUIMIENTO DE LECTURA / VISTAS DE TAREAS (Task View Tracking)
# ==============================================================================

class TareaVisualizacion(models.Model):
    """
    Registra cuando un estudiante abre o visualiza una tarea asignada,
    permitiendo al docente verificar la trazabilidad y lectura de la tarea.
    """
    tarea = models.ForeignKey(Tarea, on_delete=models.CASCADE, related_name='visualizaciones')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='vistas_tarea')
    fecha_primera_vista = models.DateTimeField(default=timezone.now)
    fecha_ultima_vista = models.DateTimeField(default=timezone.now)
    total_vistas = models.PositiveIntegerField(default=1)

    class Meta:
        db_table = 'tareas_visualizaciones'
        unique_together = ('tarea', 'estudiante')
        ordering = ['-fecha_ultima_vista']

    def __str__(self):
        return f"{self.estudiante.usuario.nombre_completo} vio {self.tarea.titulo} ({self.total_vistas} veces)"


# ==============================================================================
# RETOS Y PRÁCTICAS CON IA POR AVANCE DE TEMAS (AI Practice & Exam Simulator)
# ==============================================================================

class PracticaTema(models.Model):
    """
    Batería de ejercicios didácticos o simulador de examen generado con IA
    a partir de un tema avanzado y completado por el docente en una materia.
    """
    tema = models.ForeignKey(TemaAvance, on_delete=models.CASCADE, related_name='practicas')
    materia = models.ForeignKey(Materia, on_delete=models.CASCADE, related_name='practicas_ia')
    docente = models.ForeignKey(Docente, on_delete=models.CASCADE, related_name='practicas_creadas')
    titulo = models.CharField(max_length=250)
    descripcion = models.TextField(blank=True)
    preguntas = models.JSONField(default=list, help_text="Lista de preguntas y ejercicios didácticos estructurados")
    dificultad = models.CharField(max_length=20, default='INTERMEDIO', choices=(
        ('FACIL', 'Básico / Nivel Inicial'),
        ('INTERMEDIO', 'Intermedio / Preparación Examen'),
        ('AVANZADO', 'Avanzado / Reto Olímpico'),
    ))
    tiempo_limite_minutos = models.PositiveIntegerField(default=15)
    total_puntos = models.PositiveIntegerField(default=100)
    recompensa_xp = models.PositiveIntegerField(default=40)
    recompensa_coins = models.PositiveIntegerField(default=20)
    activo = models.BooleanField(default=True)
    generado_con_ia = models.BooleanField(default=True)
    motor_ia = models.CharField(max_length=80, default='Gemini / Heurístico Didáctico')
    fecha_creacion = models.DateTimeField(auto_now_add=True)
    fecha_actualizacion = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'practicas_tema'
        ordering = ['-fecha_creacion']

    def __str__(self):
        return f"Práctica: {self.titulo} - {self.materia.nombre}"


class IntentoPracticaEstudiante(models.Model):
    """
    Registra el intento de resolución de un estudiante en un simulador de examen / práctica con IA,
    incluyendo calificación instantánea, respuestas, explicaciones y retroalimentación pedagógica.
    """
    practica = models.ForeignKey(PracticaTema, on_delete=models.CASCADE, related_name='intentos')
    estudiante = models.ForeignKey(Estudiante, on_delete=models.CASCADE, related_name='intentos_practica')
    puntaje_obtenido = models.FloatField(default=0.0)
    total_preguntas = models.PositiveIntegerField(default=0)
    respuestas_correctas = models.PositiveIntegerField(default=0)
    respuestas_alumno = models.JSONField(default=dict, help_text="{pregunta_id: respuesta_seleccionada}")
    revision_detallada = models.JSONField(default=list, help_text="Detalle por pregunta con explicación y acierto")
    retroalimentacion_ia = models.TextField(blank=True)
    aprobado = models.BooleanField(default=False)
    tiempo_empleado_segundos = models.PositiveIntegerField(default=0)
    fecha_intento = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'intentos_practica_estudiante'
        ordering = ['-fecha_intento']

    def __str__(self):
        return f"{self.estudiante.usuario.nombre_completo} - {self.practica.titulo} ({self.puntaje_obtenido} pts)"


# ==============================================================================
# MURO DE AVISOS Y CONSULTAS POR MATERIA (Muro & Q&A)
# ==============================================================================

class MuroPublicacion(models.Model):
    TIPOS = (
        ('AVISO', 'Aviso Oficial'),
        ('CONSULTA', 'Consulta / Pregunta'),
        ('DUDA', 'Duda sobre Tarea'),
        ('RECURSO', 'Aporte o Recurso'),
    )
    espacio = models.ForeignKey(Espacio, on_delete=models.CASCADE, related_name='publicaciones_muro')
    autor = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='publicaciones_muro')
    tipo = models.CharField(max_length=20, choices=TIPOS, default='CONSULTA')
    titulo = models.CharField(max_length=250)
    contenido = models.TextField()
    fijado = models.BooleanField(default=False)
    resuelto = models.BooleanField(default=False)
    fecha_creacion = models.DateTimeField(default=timezone.now)
    fecha_actualizacion = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'muro_publicaciones'
        ordering = ['-fijado', '-fecha_creacion']

    def __str__(self):
        return f"[{self.tipo}] {self.titulo} - {self.espacio.nombre}"

    @property
    def total_comentarios(self):
        return self.comentarios.count()


class MuroComentario(models.Model):
    publicacion = models.ForeignKey(MuroPublicacion, on_delete=models.CASCADE, related_name='comentarios')
    autor = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='comentarios_muro')
    contenido = models.TextField()
    es_docente = models.BooleanField(default=False)
    es_solucion = models.BooleanField(default=False)
    fecha_creacion = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'muro_comentarios'
        ordering = ['fecha_creacion']

    def __str__(self):
        return f"Comentario de {self.autor.nombre_completo} en {self.publicacion.titulo}"



