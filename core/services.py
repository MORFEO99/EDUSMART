"""Utility services for EduSmart grade cascade updates.

Delegates cascade recalculation to core.calculo_academico so all modules
share a single source of truth for averages, academic progress, audit logs,
and BoletinTrimestral synchronization.
"""

from .models import Calificacion


def actualizar_calificacion_cascada(calificacion_id: int, nota_anterior=None, motivo='', usuario=None):
    """Recalculate aggregates after a grade has been modified."""
    from .calculo_academico import recalcular_todo_estudiante

    cal = Calificacion.objects.select_related(
        'entrega__estudiante',
        'entrega__tarea__espacio__materia',
        'docente__usuario',
    ).get(pk=calificacion_id)

    entrega = cal.entrega
    return recalcular_todo_estudiante(
        entrega.estudiante,
        tarea=entrega.tarea,
        nota_anterior=nota_anterior,
        nota_nueva=cal.nota,
        docente=cal.docente,
        usuario=usuario or (cal.docente.usuario if cal.docente else None),
        motivo=motivo or 'Actualización de calificación',
        calificacion_obj=cal,
    )
