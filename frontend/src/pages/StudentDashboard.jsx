import { useState, useEffect } from 'react';
import {
  Inbox, Award, TrendingUp, Clock, AlertCircle,
  ArrowRight, FileText, CheckCircle2,
  BookOpen, Bell, Check, MessageSquare, Sparkles,
  GraduationCap, Calendar
} from 'lucide-react';
import { dashboardAPI, notificacionesAPI } from '../api';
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

function getDeadlineStatus(fechaLimite) {
  if (!fechaLimite) {
    return { label: 'Activa', bg: '#F1F5F9', color: '#475569', border: '#E2E8F0' };
  }
  const diffMs = new Date(fechaLimite) - new Date();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = Math.ceil(diffHours / 24);
  if (diffHours <= 24) {
    return { label: 'Vence hoy', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' };
  }
  if (diffDays <= 2) {
    return { label: 'Vence mañana', bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' };
  }
  return { label: `En ${diffDays} días`, bg: '#EFF6FF', color: '#1E3A8A', border: '#BFDBFE' };
}

function getGradeBadge(promedio) {
  if (promedio >= 85) return { label: 'Excelente', bg: '#ECFDF5', color: '#059669' };
  if (promedio >= 51) return { label: 'Aprobado', bg: '#EFF6FF', color: '#1D4ED8' };
  if (promedio > 0) return { label: 'En Riesgo', bg: '#FEF2F2', color: '#DC2626' };
  return { label: 'Sin calificaciones', bg: '#F1F5F9', color: '#64748B' };
}

function getNotifConfig(tipo) {
  switch (tipo) {
    case 'CALIFICADA':
      return {
        icon: <Award size={18} />,
        bg: '#ECFDF5',
        color: '#059669',
        badge: 'Calificación',
        border: '#A7F3D0',
        actionLabel: 'Ver nota'
      };
    case 'RETROALIMENTACION':
      return {
        icon: <MessageSquare size={18} />,
        bg: '#EFF6FF',
        color: '#2563EB',
        badge: 'Retroalimentación',
        border: '#BFDBFE',
        actionLabel: 'Ver comentarios'
      };
    case 'NUEVA_TAREA':
      return {
        icon: <FileText size={18} />,
        bg: '#EEF2FF',
        color: '#4F46E5',
        badge: 'Nueva tarea',
        border: '#C7D2FE',
        actionLabel: 'Ver tarea'
      };
    case 'PROXIMA_VENCER':
      return {
        icon: <Clock size={18} />,
        bg: '#FFFBEB',
        color: '#D97706',
        badge: 'Por vencer',
        border: '#FDE68A',
        actionLabel: 'Entregar tarea'
      };
    case 'VENCIDA':
      return {
        icon: <AlertCircle size={18} />,
        bg: '#FEF2F2',
        color: '#DC2626',
        badge: 'Vencida',
        border: '#FECACA',
        actionLabel: 'Ver detalle'
      };
    case 'AVISO_NUEVO':
    case 'INVITACION_ESPACIO':
      return {
        icon: <Bell size={18} />,
        bg: '#F5F3FF',
        color: '#7C3AED',
        badge: 'Aviso',
        border: '#DDD6FE',
        actionLabel: 'Ver espacio'
      };
    default:
      return {
        icon: <Bell size={18} />,
        bg: '#F1F5F9',
        color: '#1E3A8A',
        badge: 'Notificación',
        border: '#E2E8F0',
        actionLabel: 'Ver detalle'
      };
  }
}

function formatNotifTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHrs / 24);

  if (diffMin < 1) return 'Hace un momento';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  if (diffHrs < 24) return `Hace ${diffHrs} h`;
  if (diffDays === 1) return `Ayer, ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return `${d.toLocaleDateString([], { day: '2-digit', month: 'short' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

export default function StudentDashboard({ user, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [filterType, setFilterType] = useState('todas');
  const [markingRead, setMarkingRead] = useState(false);

  useEffect(() => {
    setLoading(true);
    dashboardAPI.student()
      .then(res => {
        setData(res);
        if (res.notificaciones) {
          setNotifications(res.notificaciones);
        } else {
          notificacionesAPI.list().then(setNotifications).catch(() => {});
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleMarkAllRead = async () => {
    setMarkingRead(true);
    try {
      await notificacionesAPI.markRead();
      setNotifications(prev => prev.map(n => ({ ...n, leida: true })));
    } catch (err) {
      console.error('Error al marcar notificaciones como leídas', err);
    } finally {
      setMarkingRead(false);
    }
  };

  if (loading) return <Loading text="Cargando panel del estudiante..." />;
  if (!data) return null;

  const { kpis = {}, mis_espacios, proximas_tareas } = data;
  const espaciosList = Array.isArray(mis_espacios) ? mis_espacios : [];
  const proximasList = Array.isArray(proximas_tareas) ? proximas_tareas : [];

  const firstName = user?.first_name || user?.nombre_completo?.split(' ')[0] || 'Estudiante';
  const studentDisplayName = user?.nombre_completo || firstName;
  const pctProgreso = Math.min(100, Math.max(0, Math.round(Number(kpis?.porcentaje_progreso) || 0)));
  const promedioNum = Number(kpis?.promedio) || 0;
  const gradeBadge = getGradeBadge(promedioNum);
  const pendientesCount = Number(kpis?.tareas_pendientes) || 0;

  const unreadCount = notifications.filter(n => !n.leida).length;
  const filteredNotifications = notifications.filter(n => {
    if (filterType === 'no_leidas') return !n.leida;
    if (filterType === 'calificaciones') return n.tipo === 'CALIFICADA' || n.tipo === 'RETROALIMENTACION';
    if (filterType === 'tareas') return n.tipo === 'NUEVA_TAREA' || n.tipo === 'PROXIMA_VENCER' || n.tipo === 'VENCIDA' || n.tipo === 'AVISO_NUEVO';
    return true;
  });

  // Ring geometry for Resumen de Rendimiento
  const ringRadius = 26;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (pctProgreso / 100) * ringCirc;

  return (
    <div className="page-container">
      {/* Banner Académico Institucional */}
      <div className="acad-hero">
        <div className="acad-hero-content">
          <div className="acad-hero-meta">
            <span className="acad-role-pill">
              <GraduationCap size={13} />
              PORTAL ESTUDIANTIL · SEGUIMIENTO ACADÉMICO
            </span>
            <span className="acad-date-pill">{formatAcademicDate()}</span>
          </div>
          <h1 className="acad-hero-title">
            {getGreeting()}, {studentDisplayName}
          </h1>
          <p className="acad-hero-subtitle">
            {pendientesCount > 0
              ? `Tienes ${pendientesCount} ${pendientesCount === 1 ? 'tarea pendiente' : 'tareas pendientes'} por entregar · Cumplimiento global del ${pctProgreso}%${promedioNum > 0 ? ` · Promedio ${promedioNum}/100` : ''}.`
              : `No tienes entregas pendientes · Cumplimiento global del ${pctProgreso}%${promedioNum > 0 ? ` · Promedio ${promedioNum}/100` : ''}.`}
          </p>
        </div>

        <div className="acad-hero-actions">
          <button
            className="acad-hero-btn-glass"
            onClick={() => onNavigate('evaluaciones-ia')}
          >
            <Sparkles size={16} />
            <span>Evaluaciones IA</span>
          </button>
          <button
            className="acad-hero-btn-emerald"
            onClick={() => {
              const stId = user?.estudiante_id || user?.perfil_estudiante?.id || data?.estudiante_id;
              if (stId) {
                window.open(`/api/v2/estudiantes/${stId}/boletin-pdf/`, '_blank');
              } else {
                onNavigate('calificaciones');
              }
            }}
            title="Descargar boletín oficial de calificaciones en formato PDF"
          >
            <FileText size={16} />
            <span>Descargar Boletín (PDF)</span>
          </button>
        </div>
      </div>

      {/* Franja Ejecutiva de KPIs */}
      <div className="acad-kpi-grid">
        <div
          className="acad-kpi-card"
          style={{ borderTopColor: pendientesCount > 0 ? '#D97706' : '#059669' }}
          onClick={() => onNavigate('tareas', { filtro: 'pendientes' })}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Tareas Pendientes</div>
              <div
                className="acad-kpi-value"
                style={{ color: pendientesCount > 0 ? '#B45309' : '#059669' }}
              >
                {pendientesCount}
              </div>
            </div>
            <div className={`kpi-icon-box ${pendientesCount > 0 ? 'kpi-icon-yellow' : 'kpi-icon-green'}`}>
              <Clock size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span>{pendientesCount > 0 ? 'Por entregar' : 'Sin pendientes'}</span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#2563EB' }}
          onClick={() => onNavigate('tareas', { filtro: 'entregadas_calificadas' })}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Entregadas</div>
              <div className="acad-kpi-value">{kpis.tareas_entregadas || 0}</div>
            </div>
            <div className="kpi-icon-box kpi-icon-blue">
              <Inbox size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span>Enviadas al docente</span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#0284C7' }}
          onClick={() => onNavigate('tareas', { filtro: 'entregadas_calificadas' })}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">En Revisión</div>
              <div className="acad-kpi-value">{kpis.tareas_por_calificar || 0}</div>
            </div>
            <div className="kpi-icon-box kpi-icon-cyan">
              <AlertCircle size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span>Pendientes de nota</span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#4F46E5' }}
          onClick={() => onNavigate('progreso')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Promedio General</div>
              <div className="acad-kpi-value">
                {promedioNum > 0 ? `${promedioNum}/100` : '—'}
              </div>
            </div>
            <div className="kpi-icon-box kpi-icon-purple">
              <Award size={20} />
            </div>
          </div>
          <div className="acad-kpi-foot">
            <span style={{
              fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
              background: gradeBadge.bg, color: gradeBadge.color
            }}>
              {gradeBadge.label}
            </span>
            <ArrowRight size={13} color="#94A3B8" />
          </div>
        </div>

        <div
          className="acad-kpi-card"
          style={{ borderTopColor: '#059669' }}
          onClick={() => onNavigate('progreso')}
        >
          <div className="acad-kpi-top">
            <div>
              <div className="acad-kpi-label">Cumplimiento</div>
              <div className="acad-kpi-value">{pctProgreso}%</div>
            </div>
            <div className="kpi-icon-box kpi-icon-green">
              <TrendingUp size={20} />
            </div>
          </div>
          <div>
            <div className="acad-progress-track">
              <div
                className="acad-progress-fill"
                style={{ width: `${pctProgreso}%`, background: '#059669' }}
              />
            </div>
            <div className="acad-kpi-foot" style={{ marginTop: 6 }}>
              <span>Avance acumulado</span>
              <ArrowRight size={13} color="#94A3B8" />
            </div>
          </div>
        </div>
      </div>

      {/* Workspace Académico de 2 Columnas */}
      <div className="acad-grid-2">
        {/* Columna Izquierda: Próximas Entregas + Notificaciones Académicas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Panel 1: Próximas Entregas */}
          <div className="acad-panel">
            <div className="acad-panel-header">
              <div className="acad-panel-title">
                <div className="kpi-icon-box kpi-icon-yellow" style={{ width: 32, height: 32 }}>
                  <Calendar size={17} />
                </div>
                <span>Próximas Entregas</span>
                {proximasList.length > 0 && (
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                    background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A'
                  }}>
                    {proximasList.length}
                  </span>
                )}
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('tareas', { filtro: 'pendientes' })}
              >
                Ver mis tareas
              </button>
            </div>

            {proximasList.length === 0 ? (
              <div className="acad-panel-body" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 20px' }}>
                <CheckCircle2 size={22} color="#10B981" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0F172A' }}>
                    Sin entregas urgentes pendientes
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    No tienes tareas próximas a vencer en este momento.
                  </div>
                </div>
              </div>
            ) : (
              <div className="acad-row-list">
                {proximasList.map(t => {
                  const deadline = getDeadlineStatus(t.fecha_limite);
                  return (
                    <div
                      key={t.id}
                      className="acad-row-item"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
                    >
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                            background: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE'
                          }}>
                            {t.espacio_nombre || 'Materia'}
                          </span>
                          <span style={{
                            fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 5,
                            background: deadline.bg, color: deadline.color, border: `1px solid ${deadline.border}`
                          }}>
                            {deadline.label}
                          </span>
                        </div>

                        <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
                          {t.titulo}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4, fontSize: 12, color: '#64748B', flexWrap: 'wrap' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={12} />
                            Vence: {new Date(t.fecha_limite).toLocaleDateString()}
                          </span>
                          {t.puntaje_maximo && (
                            <span style={{ fontWeight: 600, color: '#475569' }}>
                              {t.puntaje_maximo} pts
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onNavigate('tareas', { taskId: t.id })}
                      >
                        Entregar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel 2: Centro de Notificaciones Académicas */}
          <div className="acad-panel">
            <div className="acad-panel-header">
              <div className="acad-panel-title">
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: 'linear-gradient(135deg, #1E3A8A 0%, #0284C7 100%)',
                  color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <Bell size={16} />
                </div>
                <span>Notificaciones Académicas</span>
                {unreadCount > 0 && (
                  <span style={{
                    background: '#EF4444', color: '#FFFFFF', fontSize: 11, fontWeight: 700,
                    padding: '2px 8px', borderRadius: 12
                  }}>
                    {unreadCount} nuevas
                  </span>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleMarkAllRead}
                  disabled={markingRead}
                  style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Check size={13} color="#059669" />
                  <span>{markingRead ? 'Actualizando...' : 'Marcar todas leídas'}</span>
                </button>
              )}
            </div>

            {/* Filtros compactos de notificaciones */}
            <div style={{
              display: 'flex', gap: 6, padding: '12px 20px',
              borderBottom: '1px solid #F1F5F9', overflowX: 'auto', background: '#FFFFFF'
            }}>
              {[
                { id: 'todas', label: 'Todas', count: notifications.length },
                { id: 'no_leidas', label: 'No leídas', count: unreadCount },
                { id: 'calificaciones', label: 'Calificaciones', count: notifications.filter(n => n.tipo === 'CALIFICADA' || n.tipo === 'RETROALIMENTACION').length },
                { id: 'tareas', label: 'Tareas y Avisos', count: notifications.filter(n => n.tipo === 'NUEVA_TAREA' || n.tipo === 'PROXIMA_VENCER' || n.tipo === 'VENCIDA' || n.tipo === 'AVISO_NUEVO').length },
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFilterType(f.id)}
                  style={{
                    padding: '5px 11px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                    border: filterType === f.id ? '1px solid #1E3A8A' : '1px solid #E2E8F0',
                    background: filterType === f.id ? '#1E3A8A' : '#FFFFFF',
                    color: filterType === f.id ? '#FFFFFF' : '#475569',
                    cursor: 'pointer', transition: 'all 0.15s',
                    display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap'
                  }}
                >
                  <span>{f.label}</span>
                  <span style={{
                    fontSize: 10.5, padding: '1px 5px', borderRadius: 6,
                    background: filterType === f.id ? 'rgba(255,255,255,0.25)' : '#F1F5F9',
                    color: filterType === f.id ? '#FFFFFF' : '#64748B'
                  }}>
                    {f.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Lista de Notificaciones */}
            {filteredNotifications.length === 0 ? (
              <div className="acad-panel-body" style={{ padding: '32px 20px', textAlign: 'center', color: '#64748B' }}>
                <CheckCircle2 size={32} color="#10B981" style={{ margin: '0 auto 8px', display: 'block' }} />
                <div style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>¡Estás al día!</div>
                <div style={{ fontSize: 12.5, marginTop: 4, color: '#64748B' }}>
                  {filterType === 'no_leidas'
                    ? 'No tienes notificaciones pendientes sin leer.'
                    : 'No hay notificaciones en esta categoría.'}
                </div>
              </div>
            ) : (
              <div className="acad-row-list">
                {filteredNotifications.map(n => {
                  const conf = getNotifConfig(n.tipo);
                  return (
                    <div
                      key={n.id}
                      className="acad-row-item"
                      style={{
                        background: n.leida ? undefined : '#F0F9FF',
                        borderLeft: n.leida ? '4px solid transparent' : '4px solid #0284C7',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        gap: 14, flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 200 }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: 9, flexShrink: 0,
                          background: conf.bg, color: conf.color,
                          border: `1px solid ${conf.border}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {conf.icon}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3, flexWrap: 'wrap' }}>
                            <span style={{
                              fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                              padding: '1px 6px', borderRadius: 4,
                              background: conf.bg, color: conf.color,
                              border: `1px solid ${conf.border}`
                            }}>
                              {conf.badge}
                            </span>
                            {!n.leida && (
                              <span style={{
                                width: 7, height: 7, borderRadius: '50%',
                                backgroundColor: '#0284C7', display: 'inline-block'
                              }} />
                            )}
                            <span style={{ fontSize: 11, color: '#94A3B8', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={11} />
                              {formatNotifTime(n.fecha)}
                            </span>
                          </div>

                          <div style={{
                            fontWeight: n.leida ? 500 : 700,
                            fontSize: 13.5, color: '#0F172A', lineHeight: 1.4, wordBreak: 'break-word'
                          }}>
                            {n.mensaje}
                          </div>
                        </div>
                      </div>

                      <div style={{ flexShrink: 0, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {(() => {
                          const msgLower = (n.mensaje || '').toLowerCase();
                          const esEvalIA = msgLower.includes('evaluación con ia') || msgLower.includes('evaluaciones ia') || msgLower.includes('simulador de examen');
                          if (n.tarea_id) {
                            return (
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: 12, padding: '6px 12px', whiteSpace: 'nowrap' }}
                                onClick={() => onNavigate('tareas', { taskId: n.tarea_id })}
                              >
                                {conf.actionLabel}
                              </button>
                            );
                          }
                          if (esEvalIA) {
                            return (
                              <>
                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ fontSize: 12, padding: '6px 12px', whiteSpace: 'nowrap', background: '#4338CA' }}
                                  onClick={() => onNavigate('evaluaciones-ia')}
                                >
                                  Ir a Evaluaciones IA
                                </button>
                                {n.espacio_id && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: 12, padding: '6px 10px', whiteSpace: 'nowrap' }}
                                    onClick={() => onNavigate('espacio_detail', { espacioId: n.espacio_id })}
                                  >
                                    Ver espacio
                                  </button>
                                )}
                              </>
                            );
                          }
                          if (n.espacio_id) {
                            return (
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: 12, padding: '6px 12px', whiteSpace: 'nowrap' }}
                                onClick={() => onNavigate('espacio_detail', { espacioId: n.espacio_id })}
                              >
                                Ver espacio
                              </button>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Columna Derecha: Resumen de Rendimiento + Mis Materias Activas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Panel 1: Resumen de Rendimiento */}
          <div className="acad-panel">
            <div className="acad-panel-header">
              <div className="acad-panel-title">
                <div className="kpi-icon-box kpi-icon-green" style={{ width: 32, height: 32 }}>
                  <TrendingUp size={17} />
                </div>
                <span>Resumen de Rendimiento</span>
              </div>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
                background: gradeBadge.bg, color: gradeBadge.color
              }}>
                {gradeBadge.label}
              </span>
            </div>

            <div className="acad-panel-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 16 }}>
                <div style={{ position: 'relative', width: 68, height: 68, flexShrink: 0 }}>
                  <svg width="68" height="68" viewBox="0 0 68 68">
                    <circle
                      cx="34" cy="34" r={ringRadius}
                      fill="none" stroke="#E2E8F0" strokeWidth="6"
                    />
                    <circle
                      cx="34" cy="34" r={ringRadius}
                      fill="none" stroke="#059669" strokeWidth="6"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                      strokeLinecap="round"
                      transform="rotate(-90 34 34)"
                    />
                  </svg>
                  <div style={{
                    position: 'absolute', inset: 0, display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    fontSize: 13.5, fontWeight: 800, color: '#0F172A'
                  }}>
                    {pctProgreso}%
                  </div>
                </div>

                <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Promedio</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0F172A' }}>
                      {promedioNum > 0 ? `${promedioNum}/100` : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Materias</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#0F172A' }}>
                      {espaciosList.length}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Entregadas</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#2563EB' }}>
                      {kpis.tareas_entregadas || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Por calificar</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#0284C7' }}>
                      {kpis.tareas_por_calificar || 0}
                    </div>
                  </div>
                </div>
              </div>

              <button
                className="btn btn-secondary btn-sm"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => onNavigate('progreso')}
              >
                <span>Ver Boletín y Progreso</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          {/* Panel 2: Mis Materias Activas */}
          <div className="acad-panel">
            <div className="acad-panel-header">
              <div className="acad-panel-title">
                <div className="kpi-icon-box kpi-icon-blue" style={{ width: 32, height: 32 }}>
                  <BookOpen size={17} />
                </div>
                <span>Mis Materias Activas</span>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('espacios')}
              >
                Ver todas ({espaciosList.length})
              </button>
            </div>

            {espaciosList.length === 0 ? (
              <div className="acad-panel-body" style={{ padding: '26px 20px', textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                No estás inscrito en materias actualmente.
              </div>
            ) : (
              <div className="acad-row-list">
                {espaciosList.map(esp => {
                  const accent = esp.color || '#1E3A8A';
                  const pendEsp = Number(esp.tareas_pendientes_estudiante) || 0;
                  return (
                    <div
                      key={esp.id}
                      className="acad-row-item"
                      onClick={() => onNavigate('espacio_detail', { espacioId: esp.id })}
                      style={{
                        cursor: 'pointer', display: 'flex', alignItems: 'center',
                        justifyContent: 'space-between', gap: 12
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                          background: '#F8FAFC', color: accent,
                          border: `1.5px solid ${accent}33`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          <BookOpen size={17} />
                        </div>

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' }}>
                            <span style={{
                              fontSize: 10, fontWeight: 700, color: '#1E3A8A',
                              background: '#EFF6FF', padding: '1px 6px', borderRadius: 4,
                              border: '1px solid #BFDBFE'
                            }}>
                              {esp.codigo || 'MAT'}
                            </span>
                            {pendEsp > 0 && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, color: '#B45309',
                                background: '#FFFBEB', padding: '1px 6px', borderRadius: 4,
                                border: '1px solid #FDE68A'
                              }}>
                                {pendEsp} pend.
                              </span>
                            )}
                          </div>
                          <div style={{
                            fontWeight: 700, fontSize: 13.5, color: '#0F172A',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}>
                            {esp.nombre}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 1 }}>
                            Docente: {esp.docente_nombre || 'Docente titular'}
                          </div>
                        </div>
                      </div>

                      <ArrowRight size={15} color="#94A3B8" style={{ flexShrink: 0 }} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
