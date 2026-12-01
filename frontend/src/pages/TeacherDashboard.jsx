import { useState, useEffect } from 'react';
import {
  CheckSquare, Inbox, Award, ArrowRight,
  Clock, FileText, FileSpreadsheet, School, Sparkles,
  BookOpen, Calendar, Users, GraduationCap, CheckCircle2
} from 'lucide-react';
import { dashboardAPI } from '../api';
import { Loading } from '../components';

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Buenos días';
  if (hr < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

function formatAcademicDate() {
  const raw = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function TeacherDashboard({ user, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardAPI.teacher()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading text="Cargando panel docente..." />;
  if (!data) return null;

  const { kpis = {}, actividad_reciente, espacios, ultimas_tareas } = data;
  const espaciosList = Array.isArray(espacios) ? espacios : [];
  const tareasList = Array.isArray(ultimas_tareas) ? ultimas_tareas : [];
  const actividadList = Array.isArray(actividad_reciente) ? actividad_reciente : [];

  const totalEstudiantes = espaciosList.reduce((acc, e) => acc + (Number(e.total_estudiantes) || 0), 0);
  const pendientesCount = Number(kpis.entregas_pendientes) || 0;
  const calificadasCount = Number(kpis.tareas_calificadas) || 0;
  const totalRecibidas = pendientesCount + calificadasCount;
  const pctRevisadas = totalRecibidas > 0 ? Math.round((calificadasCount / totalRecibidas) * 100) : 100;
  const teacherName = user?.nombre_completo || user?.first_name || 'Docente';

  return (
    <div className="page-container">
      {/* Banner Académico Institucional */}
      <div className="acad-hero">
        <div className="acad-hero-content">
          <div className="acad-hero-meta">
            <span className="acad-role-pill">
              <GraduationCap size={13} />
              PORTAL DOCENTE · GESTIÓN ACADÉMICA
            </span>
            <span className="acad-date-pill">{formatAcademicDate()}</span>
          </div>
          <h1 className="acad-hero-title">
            {getGreeting()}, {teacherName}
          </h1>
          <p className="acad-hero-subtitle">
            {pendientesCount > 0
              ? `Tienes ${pendientesCount} ${pendientesCount === 1 ? 'entrega pendiente' : 'entregas pendientes'} por revisar entre tus ${kpis.mis_espacios || espaciosList.length} materias activas.`
              : `Todas tus entregas recibidas están al día en tus ${kpis.mis_espacios || espaciosList.length} materias activas.`}
          </p>
        </div>

        <div className="acad-hero-actions">
          <button
            className="acad-hero-btn-solid"
            onClick={() => onNavigate('resultados')}
          >
            <FileSpreadsheet size={16} color="#1E3A8A" />
            <span>Planilla de Notas (Excel)</span>
          </button>
          <button
            className="acad-hero-btn-glass"
            onClick={() => onNavigate('evaluaciones-ia')}
          >
            <Sparkles size={16} />
            <span>Evaluaciones IA</span>
          </button>
        </div>
      </div>

      {/* Franja Ejecutiva de KPIs */}
      <div className="acad-kpi-grid">
        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#1E3A8A' }}
          onClick={() => onNavigate('colegios')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Materias Activas</div>
              <div className="acad-kpi-value">{kpis.mis_espacios || 0}</div>
            </div>
            <div className="kpi-icon-box kpi-icon-blue">
              <School size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Users size={13} color="#1E3A8A" />
              {totalEstudiantes} estudiantes inscritos
            </span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#4F46E5' }}
          onClick={() => onNavigate('tareas')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Tareas Publicadas</div>
              <div className="acad-kpi-value">{kpis.tareas_creadas || 0}</div>
            </div>
            <div className="kpi-icon-box kpi-icon-purple">
              <CheckSquare size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span>Actividades asignadas</span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: pendientesCount > 0 ? '#D97706' : '#059669' }}
          onClick={() => onNavigate('entregas')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Por Revisar</div>
              <div
                className="acad-kpi-value"
                style={{ color: pendientesCount > 0 ? '#B45309' : '#059669' }}
              >
                {pendientesCount}
              </div>
            </div>
            <div className={`kpi-icon-box ${pendientesCount > 0 ? 'kpi-icon-yellow' : 'kpi-icon-green'}`}>
              <Inbox size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span style={{ color: pendientesCount > 0 ? '#B45309' : '#059669', fontWeight: 600 }}>
              {pendientesCount > 0 ? 'Pendientes de calificación' : 'Todo al día'}
            </span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#059669' }}
          onClick={() => onNavigate('resultados')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Entregas Calificadas</div>
              <div className="acad-kpi-value">{calificadasCount}</div>
            </div>
            <div className="kpi-icon-box kpi-icon-green">
              <Award size={20} />
            </div>
          </div>
          <div>
            <div className="acad-progress-track">
              <div
                className="acad-progress-fill"
                style={{ width: `${pctRevisadas}%`, background: '#059669' }}
              />
            </div>
            <div className="acad-kpi-foot" style={{ marginTop: 6 }}>
              <span>{pctRevisadas}% de avance de revisión</span>
              <ArrowRight size={13} color="#94A3B8" />
            </div>
          </div>
        </div>
      </div>

      {/* Materias y Cursos Activos */}
      {espaciosList.length > 0 && (
        <div className="acad-panel" style={{ marginBottom: 22 }}>
          <div className="acad-panel-header">
            <div className="acad-panel-title">
              <div className="kpi-icon-box kpi-icon-blue" style={{ width: 32, height: 32 }}>
                <BookOpen size={17} />
              </div>
              <span>Espacios Académicos Activos</span>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                background: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE'
              }}>
                {espaciosList.length}
              </span>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('colegios')}
            >
              Ver todos
            </button>
          </div>

          <div className="acad-panel-body">
            <div className="acad-spaces-strip">
              {espaciosList.slice(0, 6).map(esp => {
                const accent = esp.color || '#1E3A8A';
                return (
                  <div
                    key={esp.id}
                    className="acad-space-mini"
                    style={{ borderLeft: `4px solid ${accent}` }}
                    onClick={() => onNavigate('espacio-detalle', { espacioId: esp.id })}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{
                        fontSize: 10.5, fontWeight: 700, color: '#1E3A8A',
                        background: '#EFF6FF', border: '1px solid #BFDBFE',
                        padding: '2px 7px', borderRadius: 5, letterSpacing: '0.3px'
                      }}>
                        {esp.codigo || 'MATERIA'}
                      </span>
                      <ArrowRight size={14} color="#94A3B8" />
                    </div>

                    <div style={{
                      fontSize: 14, fontWeight: 700, color: '#0F172A',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                    }}>
                      {esp.nombre}
                    </div>

                    {(esp.colegio_nombre || esp.curso_nombre) && (
                      <div style={{
                        fontSize: 11.5, color: '#64748B',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}>
                        {[esp.colegio_nombre, esp.curso_nombre].filter(Boolean).join(' · ')}
                      </div>
                    )}

                    <div style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      paddingTop: 8, marginTop: 'auto', borderTop: '1px solid #F1F5F9',
                      fontSize: 11.5, color: '#475569', fontWeight: 600
                    }}>
                      <span>{esp.total_estudiantes || 0} est.</span>
                      <span>{esp.total_tareas || 0} tareas</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Workspace Académico de 2 Columnas */}
      <div className="acad-grid-2">
        {/* Izquierda: Tareas Publicadas Recientemente */}
        <div className="acad-panel">
          <div className="acad-panel-header">
            <div className="acad-panel-title">
              <div className="kpi-icon-box kpi-icon-purple" style={{ width: 32, height: 32 }}>
                <FileText size={17} />
              </div>
              <span>Tareas Publicadas Recientemente</span>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('tareas')}>
              Gestionar tareas
            </button>
          </div>

          {tareasList.length === 0 ? (
            <div className="acad-panel-body" style={{ textAlign: 'center', padding: '32px 20px', color: '#64748B' }}>
              <FileText size={32} color="#CBD5E1" style={{ margin: '0 auto 8px', display: 'block' }} />
              <div style={{ fontWeight: 600, fontSize: 13.5, color: '#334155' }}>
                No hay tareas publicadas recientemente
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Crea una nueva actividad desde el botón superior cuando estés listo.
              </div>
            </div>
          ) : (
            <div className="acad-row-list">
              {tareasList.map(t => {
                const totalEnt = Number(t.total_entregas ?? t.entregadas) || 0;
                const totalAlum = Number(t.total_alumnos) || 0;
                const pctEnt = totalAlum > 0 ? Math.min(100, Math.round((totalEnt / totalAlum) * 100)) : null;

                return (
                  <div
                    key={t.id}
                    className="acad-row-item"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}
                  >
                    <div style={{ flex: 1, minWidth: 210 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                          background: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE'
                        }}>
                          {t.espacio_nombre}
                        </span>
                        <span style={{
                          fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                          background: t.esta_vencida ? '#FEF2F2' : '#ECFDF5',
                          color: t.esta_vencida ? '#DC2626' : '#059669'
                        }}>
                          {t.esta_vencida ? 'Cerrada' : 'Activa'}
                        </span>
                      </div>

                      <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
                        {t.titulo}
                      </div>

                      <div style={{
                        display: 'flex', alignItems: 'center', gap: 12, marginTop: 6,
                        fontSize: 12, color: '#64748B', flexWrap: 'wrap'
                      }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} />
                          Límite: {new Date(t.fecha_limite).toLocaleDateString()}
                        </span>
                        <span style={{ color: '#059669', fontWeight: 600 }}>
                          {totalAlum > 0 ? `${totalEnt}/${totalAlum} entregas` : `${totalEnt} entregas`}
                        </span>
                      </div>

                      {pctEnt !== null && (
                        <div className="acad-progress-track" style={{ marginTop: 8, maxWidth: 220 }}>
                          <div
                            className="acad-progress-fill"
                            style={{ width: `${pctEnt}%`, background: '#2563EB' }}
                          />
                        </div>
                      )}
                    </div>

                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => onNavigate('entregas', { filterTaskId: t.id })}
                    >
                      Ver entregas
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Derecha: Entregas Recientes de Estudiantes */}
        <div className="acad-panel">
          <div className="acad-panel-header">
            <div className="acad-panel-title">
              <div className="kpi-icon-box kpi-icon-yellow" style={{ width: 32, height: 32 }}>
                <Inbox size={17} />
              </div>
              <span>Entregas Recientes</span>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('entregas')}>
              Ver todas
            </button>
          </div>

          {actividadList.length === 0 ? (
            <div className="acad-panel-body" style={{ textAlign: 'center', padding: '32px 20px', color: '#64748B' }}>
              <CheckCircle2 size={32} color="#10B981" style={{ margin: '0 auto 8px', display: 'block' }} />
              <div style={{ fontWeight: 600, fontSize: 13.5, color: '#334155' }}>
                Sin entregas recientes por mostrar
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Cuando tus estudiantes envíen trabajos aparecerán aquí.
              </div>
            </div>
          ) : (
            <div className="acad-row-list">
              {actividadList.map((act, idx) => (
                <div
                  key={idx}
                  className="acad-row-item"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, flex: 1, minWidth: 0 }}>
                    <div
                      className="kpi-icon-box"
                      style={{
                        width: 34, height: 34, borderRadius: 9,
                        background: act.calificada ? '#ECFDF5' : '#FFFBEB',
                        color: act.calificada ? '#059669' : '#D97706'
                      }}
                    >
                      {act.calificada ? <Award size={16} /> : <Inbox size={16} />}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                          padding: '1px 6px', borderRadius: 4,
                          background: act.calificada ? '#ECFDF5' : '#FFFBEB',
                          color: act.calificada ? '#059669' : '#B45309'
                        }}>
                          {act.calificada ? 'Calificada' : 'Pendiente'}
                        </span>
                        <span style={{ fontSize: 11, color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Clock size={10} />
                          {new Date(act.fecha).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      </div>

                      <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A', lineHeight: 1.35 }}>
                        {act.titulo}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                        {act.espacio}
                      </div>
                    </div>
                  </div>

                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ flexShrink: 0 }}
                    onClick={() => onNavigate('entregas', { filterTaskId: act.tarea_id })}
                  >
                    {act.calificada ? 'Ver nota' : 'Revisar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
