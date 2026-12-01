import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, BookOpen, ClipboardList, Users, Award,
  CheckCircle, AlertCircle, ChevronDown, ChevronRight,
  Calendar, FileText, Eye, EyeOff, BarChart2, Plus, X,
  Upload, Send, Check, Target, Sparkles, MessageSquare, Calculator, Play, AlertTriangle
} from 'lucide-react';
import { Loading, EmptyState, Modal, Alert } from '../components';
import { getNoteColor } from '../utils';
import { GradeSubmissionModal } from './TeacherViews';
import { SubmitTaskForm } from './MyTasks';
import SendReportModal from '../components/SendReportModal';
import MuroMateria from '../components/MuroMateria';
import ExamSimulatorRunner from '../components/ExamSimulatorRunner';

import apiFetch, { recursosAPI, topicTrackerAPI, aiPracticeAPI } from '../api';

function getBadgeStyle(estado, vencida) {
  if (estado === 'CALIFICADO' || estado === 'CALIFICADA') return { background: '#DCFCE7', color: '#166534' };
  if (vencida) return { background: '#FEE2E2', color: '#991B1B' };
  return { background: '#FEF3C7', color: '#92400E' };
}

// ─────────────────────────────────────────────────────────────
// Form: Crear Tarea dentro del Espacio
// ─────────────────────────────────────────────────────────────
function FormCrearTarea({ espacioId, onClose, onSaved }) {
  const defaultTrim = (() => {
    const m = new Date().getMonth() + 1;
    return m <= 5 ? '1' : m <= 8 ? '2' : '3';
  })();
  const [form, setForm] = useState({
    titulo: '', descripcion: '', fecha_limite: '', puntaje_maximo: 100, indicaciones: '', trimestre: defaultTrim
  });
  const [archivos, setArchivos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e) => {
    if (e.target.files) {
      setArchivos(Array.from(e.target.files));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titulo || !form.fecha_limite) return setError('Título y fecha límite son obligatorios');
    setLoading(true);
    setError('');
    
    try {
      const formData = new FormData();
      formData.append('titulo', form.titulo);
      formData.append('descripcion', form.descripcion);
      formData.append('indicaciones', form.indicaciones);
      formData.append('fecha_limite', form.fecha_limite);
      formData.append('puntaje_maximo', form.puntaje_maximo);
      formData.append('trimestre', form.trimestre);
      
      archivos.forEach(file => {
        formData.append('archivos', file);
      });

      await apiFetch(`/api/v2/espacios/${espacioId}/crear-tarea/`, {
        method: 'POST',
        body: formData
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Error al crear la tarea');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && <div style={{ padding: '8px 12px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, color: '#DC2626', marginBottom: 14, fontSize: 13 }}>{error}</div>}
      <div className="form-group">
        <label className="form-label">Título de la tarea *</label>
        <input className="form-control" placeholder="Ej: Informe de Laboratorio N°1" value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} required />
      </div>
      <div className="form-group">
        <label className="form-label">Descripción</label>
        <textarea className="form-control" rows={3} placeholder="Describe la actividad..." value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} />
      </div>
      <div className="form-group">
        <label className="form-label">Indicaciones específicas</label>
        <textarea className="form-control" rows={2} placeholder="Formato, criterios, normas..." value={form.indicaciones} onChange={e => setForm({ ...form, indicaciones: e.target.value })} />
      </div>
      <div className="form-group">
        <label className="form-label">Adjuntar archivos (opcional)</label>
        <input 
          type="file" 
          multiple 
          className="form-control" 
          onChange={handleFileChange} 
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.zip"
          style={{ padding: '8px' }}
        />
        {archivos.length > 0 && (
          <div style={{ fontSize: 12, color: '#1E3A8A', marginTop: 6 }}>
            {archivos.length} archivo(s) seleccionado(s)
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <div className="form-group">
          <label className="form-label">Trimestre *</label>
          <select className="form-control" value={form.trimestre} onChange={e => setForm({ ...form, trimestre: e.target.value })}>
            <option value="1">1er Trimestre</option>
            <option value="2">2do Trimestre</option>
            <option value="3">3er Trimestre</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Fecha y hora límite *</label>
          <input className="form-control" type="datetime-local" value={form.fecha_limite} onChange={e => setForm({ ...form, fecha_limite: e.target.value })} required />
        </div>
        <div className="form-group">
          <label className="form-label">Puntaje máximo</label>
          <input className="form-control" type="number" min={1} max={100} value={form.puntaje_maximo} onChange={e => setForm({ ...form, puntaje_maximo: parseInt(e.target.value) || 100 })} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Publicando...' : 'Publicar tarea'}
        </button>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────
// Sub-component: Reporte de alumnos por tarea
// ─────────────────────────────────────────────────────────────
function ReporteTarea({ tarea }) {
  const [tab, setTab] = useState('presentaron');

  const entregasArr = Array.isArray(tarea.entregas) ? tarea.entregas : [];
  const presentaron = entregasArr.filter(e => e.calificacion || (e.archivo_nombre && e.archivo_nombre !== 'Sin archivo'));
  const noPresentaron = entregasArr.filter(e => !presentaron.includes(e));
  const vieron = entregasArr.filter(e => presentaron.includes(e) || (e.estado && e.estado !== 'ASIGNADA'));
  const noVieron = entregasArr.filter(e => !vieron.includes(e));

  const listToShow = tab === 'presentaron' ? presentaron
    : tab === 'no_presentaron' ? noPresentaron
    : tab === 'vieron' ? vieron
    : noVieron;

  const tabs = [
    { id: 'presentaron', label: `Entregaron (${presentaron.length})`, color: '#166534', bg: '#DCFCE7' },
    { id: 'no_presentaron', label: `Faltan (${noPresentaron.length})`, color: '#991B1B', bg: '#FEE2E2' },
    { id: 'vieron', label: `Vieron (${vieron.length})`, color: '#1E3A8A', bg: '#DBEAFE' },
    { id: 'no_vieron', label: `No vieron (${noVieron.length})`, color: '#92400E', bg: '#FEF3C7' },
  ];

  return (
    <div style={{ padding: '12px 18px', background: '#F8FAFC', borderTop: '1px solid #E2E8F0' }}>
      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              padding: '4px 12px', borderRadius: 20, border: 'none',
              fontSize: 11, fontWeight: 700, cursor: 'pointer',
              background: tab === t.id ? t.bg : '#F1F5F9',
              color: tab === t.id ? t.color : '#64748B',
              transition: 'all 0.15s',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {listToShow.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#94A3B8', fontSize: 12, padding: '10px 0' }}>
          Ningún estudiante en esta lista.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {listToShow.map((ent, idx) => (
            <div key={ent.id || idx} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 12px', background: '#FFFFFF',
              borderRadius: 8, border: '1px solid #E2E8F0',
            }}>
              <div style={{
                width: 30, height: 30, borderRadius: '50%',
                background: '#1E3A8A', color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 700, flexShrink: 0,
              }}>
                {ent.estudiante_nombre?.slice(0, 2).toUpperCase() || 'ES'}
              </div>
              <span style={{ flex: 1, fontSize: 13, fontWeight: 500, color: '#0F172A' }}>
                {ent.estudiante_nombre}
              </span>
              {tab === 'presentaron' && ent.calificacion && (
                <span style={{ fontSize: 13, fontWeight: 700, color: getNoteColor(ent.calificacion.nota) }}>
                  {ent.calificacion.nota}/100
                </span>
              )}
              {tab === 'presentaron' && !ent.calificacion && (
                <span style={{ fontSize: 11, color: '#D97706', fontWeight: 600 }}>Sin calificar</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Sub-component: Lista de entregas de una tarea
// ─────────────────────────────────────────────────────────────
function EntregasTarea({ tarea, onCalificar }) {
  const entregasArr = Array.isArray(tarea.entregas) ? tarea.entregas : [];
  return (
    <div style={{ borderTop: '1px solid #F1F5F9', background: '#F8FAFC' }}>
      {entregasArr.length === 0 ? (
        <div style={{ padding: '16px 18px', textAlign: 'center', fontSize: 13, color: '#94A3B8' }}>
          Ningún estudiante ha entregado esta tarea aún.
        </div>
      ) : (
        <div>
          <div style={{
            padding: '8px 18px', fontSize: 11, fontWeight: 700,
            color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px',
            borderBottom: '1px solid #E2E8F0',
          }}>
            {entregasArr.length} entrega{entregasArr.length !== 1 ? 's' : ''} recibida{entregasArr.length !== 1 ? 's' : ''}
          </div>

          {entregasArr.map((ent, idx) => (
            <div key={ent.id || idx} style={{
              padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 12,
              borderBottom: idx < entregasArr.length - 1 ? '1px solid #F1F5F9' : 'none',
              background: '#FFFFFF',
            }}>
              <div style={{
                width: 34, height: 34, borderRadius: '50%',
                background: '#5B5FC7', color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700, flexShrink: 0,
              }}>
                {ent.estudiante_nombre?.slice(0, 2).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: '#0F172A' }}>{ent.estudiante_nombre}</div>
                <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 1 }}>
                  {ent.archivo_nombre} · {ent.fecha_entrega}
                </div>
                {ent.calificacion?.retroalimentacion && (
                  <div style={{ fontSize: 11, color: '#16A34A', marginTop: 2 }}>
                    💬 {ent.calificacion.retroalimentacion}
                  </div>
                )}
              </div>

              {ent.calificacion ? (
                <span style={{ fontWeight: 700, fontSize: 15, color: getNoteColor(ent.calificacion.nota), minWidth: 50, textAlign: 'right' }}>
                  {ent.calificacion.nota}/100
                </span>
              ) : (
                <span style={{ fontSize: 11, color: '#D97706', fontWeight: 600 }}>Sin calificar</span>
              )}

              <button
                className="btn btn-primary btn-sm"
                style={{ fontSize: 11, flexShrink: 0 }}
                onClick={() => onCalificar({ ...ent, tarea_titulo: tarea.titulo, tarea_id: tarea.id })}
              >
                <Award size={12} /> {ent.calificacion ? 'Modificar nota' : 'Calificar'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Student task badge helper
// ─────────────────────────────────────────────────────────────
function getEstadoBadge(estado, esta_vencida) {
  if (estado === 'CALIFICADA') return { label: 'Calificada', bg: '#DCFCE7', color: '#166534' };
  if (estado === 'ENTREGADA' || estado === 'EN_REVISION') return { label: 'Entregada', bg: '#DBEAFE', color: '#1E3A8A' };
  if (esta_vencida || estado === 'VENCIDA') return { label: 'Vencida', bg: '#FEE2E2', color: '#991B1B' };
  return { label: 'Pendiente', bg: '#FEF3C7', color: '#92400E' };
}

// ─────────────────────────────────────────────────────────────
// Main page
// ─────────────────────────────────────────────────────────────
export default function EspacioDetallePage({ espacioId, onBack, user, defaultTab, embedded = false }) {
  const isEstudiante = user?.rol === 'ESTUDIANTE';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openTarea, setOpenTarea] = useState(null);
  const [vistaExpandida, setVistaExpandida] = useState({});
  const [gradingEntrega, setGradingEntrega] = useState(null);
  const [showCrearTarea, setShowCrearTarea] = useState(false);
  const [activeTab, setActiveTab] = useState(defaultTab || (isEstudiante ? 'contenidos' : 'tareas'));
  const [submitTarea, setSubmitTarea] = useState(null);  // tarea to submit for student
  const [reportStudent, setReportStudent] = useState(null);
  const [showAddTema, setShowAddTema] = useState(false);
  const [formTema, setFormTema] = useState({ titulo: '', unidad: '', descripcion: '', estado: 'COMPLETADO', auto_generar_ia: true });
  const [archivoTema, setArchivoTema] = useState(null);
  const [showAddRecurso, setShowAddRecurso] = useState(false);
  const [formRecurso, setFormRecurso] = useState({ titulo: '', descripcion: '', enlace_url: '', tipo: 'PDF', terminado: true });
  const [archivoRecurso, setArchivoRecurso] = useState(null);
  const [practicaActiva, setPracticaActiva] = useState(null);
  const [generandoTemaId, setGenerandoTemaId] = useState(null);
  const [contentToast, setContentToast] = useState(null);
  const [submittingModal, setSubmittingModal] = useState(false);
  const [modalError, setModalError] = useState('');

  const showToastBanner = (text, type = 'success', ms = 8000) => {
    setContentToast({ text, type });
    if (ms > 0) setTimeout(() => setContentToast(null), ms);
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      if (isEstudiante) {
        const [tareasRes, espInfo] = await Promise.all([
          apiFetch(`/api/tareas/?espacio_id=${espacioId}&filtro=todas`).catch(() => []),
          apiFetch(`/api/espacios/${espacioId}/`).catch(() => ({ espacio: { nombre: 'Materia' } }))
        ]);
        setData({
          espacio: espInfo?.espacio || espInfo,
          tareas: Array.isArray(tareasRes) ? tareasRes : [],
          estudiantes: [],
          temas_avance: espInfo?.temas_avance || [],
          practicas_espacio: espInfo?.practicas_espacio || [],
          recursos: espInfo?.recursos || []
        });
      } else {
        const [res, espInfo] = await Promise.all([
          apiFetch(`/api/v2/espacios/${espacioId}/tareas/`),
          apiFetch(`/api/espacios/${espacioId}/`).catch(() => ({}))
        ]);
        setData({
          ...res,
          espacio: espInfo?.espacio ? { ...res.espacio, ...espInfo.espacio } : res.espacio,
          temas_avance: espInfo?.temas_avance || [],
          practicas_espacio: espInfo?.practicas_espacio || [],
          recursos: espInfo?.recursos || []
        });
      }
    } catch (err) {
      setError(err.message || 'Error cargando el espacio');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (espacioId) loadData();
  }, [espacioId]);

  const toggleVista = (tareaId, vista) => {
    setVistaExpandida(prev => {
      if (prev[tareaId] === vista) return { ...prev, [tareaId]: null };
      return { ...prev, [tareaId]: vista };
    });
  };

  if (loading) return <div className="page-container"><Loading text="Cargando espacio académico..." /></div>;

  if (error) return (
    <div className={embedded ? '' : 'page-container'} style={embedded ? { padding: '16px 20px' } : undefined}>
      {!embedded && (
        <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>
          <ArrowLeft size={14} /> Volver
        </button>
      )}
      <div style={{ padding: 20, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, color: '#DC2626' }}>
        <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} /> {error}
      </div>
    </div>
  );

  const espacio = data?.espacio;
  const tareas = data?.tareas || [];
  const estudiantes = data?.estudiantes || [];
  const temasAvance = data?.temas_avance || [];
  const practicasEspacio = data?.practicas_espacio || [];
  const recursos = data?.recursos || [];
  const totalEntregas = tareas.reduce((acc, t) => acc + (t.total_entregas || (t.mi_entrega ? 1 : 0) || 0), 0);
  const pendientesCalificar = tareas.reduce((acc, t) => acc + (Array.isArray(t.entregas) ? t.entregas.filter(e => !e?.calificacion).length : 0), 0);
  const entregadasEstudiante = tareas.filter(t => t.mi_entrega).length;
  const pendientesEstudiante = tareas.filter(t => !t.mi_entrega && !t.esta_vencida).length;
  const isAnalisisNumerico = (espacio?.codigo === 'AN2026') ||
    (espacio?.materia && espacio.materia.toLowerCase().includes('numér')) ||
    (espacio?.nombre && espacio.nombre.toLowerCase().includes('numér'));

  return (
    <div className={embedded ? '' : 'page-container'} style={embedded ? { padding: '16px 20px' } : undefined}>
      {/* Back + Breadcrumb */}
      <div style={{ marginBottom: 16 }}>
        {!embedded && (
          <button className="btn btn-outline btn-sm" onClick={onBack} style={{ marginBottom: 14 }}>
            <ArrowLeft size={14} /> {isEstudiante ? 'Volver a mis materias' : 'Volver a mis colegios'}
          </button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748B', marginBottom: 10 }}>
          <span style={{ fontWeight: 600 }}>{espacio?.colegio_nombre || espacio?.colegio || 'Institución'}</span>
          <ChevronRight size={12} />
          <span style={{ fontWeight: 600 }}>{espacio?.curso_nombre || espacio?.curso || 'Curso'}</span>
          <ChevronRight size={12} />
          <span style={{ color: '#1E3A8A', fontWeight: 700 }}>{espacio?.materia_nombre || espacio?.materia || espacio?.nombre || 'Espacio'}</span>
        </div>

        {/* Header card */}
        <div style={{
          background: 'linear-gradient(135deg, #0F1E3D 0%, #1E3A8A 100%)',
          borderRadius: 12, padding: '18px 24px',
          display: 'flex', alignItems: 'center', gap: 16, color: 'white',
        }}>
          <div style={{
            width: 50, height: 50, borderRadius: 10,
            background: 'rgba(255,255,255,0.15)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <BookOpen size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{espacio?.materia || espacio?.nombre}</div>
            <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>
              {[espacio?.colegio, espacio?.curso].filter(Boolean).join(' · ')}
            </div>
            {isAnalisisNumerico && (
              <div style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.18)', padding: '3px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600 }}>
                <Calculator size={12} /> Materia Oficial · Métodos Numéricos Computacionales (USB)
              </div>
            )}
          </div>
          {/* Stats */}
          <div style={{ display: 'flex', gap: 24, fontSize: 13, textAlign: 'center' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 22 }}>{tareas.length}</div>
              <div style={{ opacity: 0.7 }}>Tareas</div>
            </div>
            {!isEstudiante ? (
              <>
                <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 22 }}>{totalEntregas}</div>
                  <div style={{ opacity: 0.7 }}>Entregas</div>
                </div>
                <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 22, color: pendientesCalificar > 0 ? '#FCD34D' : '#6EE7B7' }}>
                    {pendientesCalificar}
                  </div>
                  <div style={{ opacity: 0.7 }}>Por calificar</div>
                </div>
              </>
            ) : (
              <>
                <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 22, color: '#6EE7B7' }}>{entregadasEstudiante}</div>
                  <div style={{ opacity: 0.7 }}>Entregadas</div>
                </div>
                <div style={{ width: 1, background: 'rgba(255,255,255,0.2)' }} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 22, color: pendientesEstudiante > 0 ? '#FCD34D' : '#6EE7B7' }}>
                    {pendientesEstudiante}
                  </div>
                  <div style={{ opacity: 0.7 }}>Pendientes</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main tab navigation */}
      <div className="teams-tabs" style={{ marginBottom: 16 }}>
        <button className={`teams-tab ${activeTab === 'contenidos' ? 'active' : ''}`} onClick={() => setActiveTab('contenidos')}>
          <BookOpen size={13} /> Contenidos y Temas ({temasAvance.length + recursos.length})
        </button>
        <button className={`teams-tab ${activeTab === 'tareas' ? 'active' : ''}`} onClick={() => setActiveTab('tareas')}>
          <ClipboardList size={13} /> Tareas ({tareas.length})
        </button>
        {!isEstudiante && (
          <button className={`teams-tab ${activeTab === 'estudiantes' ? 'active' : ''}`} onClick={() => setActiveTab('estudiantes')}>
            <Users size={13} /> Estudiantes ({estudiantes.length})
          </button>
        )}
        <button
          className={`teams-tab ${activeTab === 'muro' ? 'active' : ''}`}
          onClick={() => setActiveTab('muro')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <MessageSquare size={13} color={activeTab === 'muro' ? '#059669' : '#64748B'} />
          <span>Muro y Consultas</span>
        </button>
        {!isEstudiante && (
          <button
            className="btn btn-primary btn-sm"
            style={{ marginLeft: 'auto' }}
            onClick={() => setShowCrearTarea(true)}
          >
            <Plus size={13} /> Nueva tarea
          </button>
        )}
      </div>

      {/* ── Contenidos y Temas Avanzados ── */}
      {activeTab === 'contenidos' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {contentToast && (
            <div style={{
              background: contentToast.type === 'warning' ? '#FFFBEB' : contentToast.type === 'error' ? '#FEF2F2' : '#ECFDF5',
              border: `1px solid ${contentToast.type === 'warning' ? '#FDE68A' : contentToast.type === 'error' ? '#FECACA' : '#A7F3D0'}`,
              color: contentToast.type === 'warning' ? '#92400E' : contentToast.type === 'error' ? '#991B1B' : '#065F46',
              borderRadius: 10, padding: '12px 16px', fontSize: 13, fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {contentToast.type === 'warning' ? <AlertTriangle size={16} /> : <Sparkles size={16} />}
                {contentToast.text}
              </span>
              <button onClick={() => setContentToast(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
                <X size={14} />
              </button>
            </div>
          )}

          {/* Cuestionarios IA disponibles en esta Materia (para el estudiante) */}
          {isEstudiante && practicasEspacio.length > 0 && (
            <div style={{ background: 'linear-gradient(135deg, #EEF2FF, #F5F3FF)', border: '1px solid #C7D2FE', borderRadius: 10, padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 800, color: '#312E81', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={16} color="#4F46E5" /> Cuestionarios y Simuladores IA Disponibles
                  </h3>
                  <p style={{ fontSize: 12, color: '#4338CA', margin: '2px 0 0' }}>
                    Resuelve las evaluaciones generadas por tu docente a partir de los documentos subidos
                  </p>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, background: '#4F46E5', color: '#FFFFFF', padding: '4px 10px', borderRadius: 12 }}>
                  {practicasEspacio.length} {practicasEspacio.length === 1 ? 'cuestionario' : 'cuestionarios'}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {practicasEspacio.map(pr => (
                  <div key={pr.id} style={{
                    background: '#FFFFFF', border: '1px solid #C7D2FE', borderRadius: 8, padding: '12px 14px',
                    display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10
                  }}>
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: '#1E1B4B' }}>{pr.titulo}</div>
                      <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 3 }}>
                        Tema: <strong>{pr.tema_titulo}</strong> · {pr.total_preguntas} preguntas
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setPracticaActiva(pr.id)}
                      style={{ background: '#4F46E5', justifyContent: 'center', fontWeight: 700 }}
                    >
                      <Play size={12} fill="#FFFFFF" /> Resolver Cuestionario IA
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sección 1: Temas Avanzados por el Docente */}
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BookOpen size={16} color="#1E3A8A" /> Temas Avanzados por el Maestro
                </h3>
                <p style={{ fontSize: 12, color: '#64748B', margin: '2px 0 0' }}>
                  Plan de unidades y contenidos curriculares avanzados en la materia
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, background: '#EFF6FF', color: '#1E3A8A', padding: '4px 10px', borderRadius: 12 }}>
                  {temasAvance.length} {temasAvance.length === 1 ? 'tema' : 'temas'}
                </span>
                {!isEstudiante && espacio?.materia_id && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowAddTema(true)}
                    style={{ background: '#1E3A8A', fontSize: 11.5, padding: '4px 10px' }}
                  >
                    <Plus size={12} /> Agregar Tema
                  </button>
                )}
              </div>
            </div>

            {temasAvance.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Sin temas registrados aún"
                description="El maestro aún no ha registrado unidades o temas avanzados en esta materia."
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {temasAvance.map((tema, idx) => {
                  const isCompletado = tema.estado === 'COMPLETADO';
                  const isEnProgreso = tema.estado === 'EN_PROGRESO';
                  return (
                    <div
                      key={tema.id || idx}
                      style={{
                        border: '1px solid #E2E8F0',
                        borderLeft: `4px solid ${isCompletado ? '#10B981' : (isEnProgreso ? '#2563EB' : '#94A3B8')}`,
                        borderRadius: 8,
                        padding: '12px 16px',
                        background: '#F8FAFC'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                        <div>
                          {tema.unidad && (
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#1E3A8A', textTransform: 'uppercase', marginBottom: 2 }}>
                              {tema.unidad}
                            </div>
                          )}
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A' }}>
                            {tema.titulo}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: 12,
                            background: isCompletado ? '#ECFDF5' : (isEnProgreso ? '#EFF6FF' : '#F1F5F9'),
                            color: isCompletado ? '#065F46' : (isEnProgreso ? '#1E40AF' : '#475569'),
                            border: `1px solid ${isCompletado ? '#A7F3D0' : (isEnProgreso ? '#BFDBFE' : '#E2E8F0')}`
                          }}>
                            {isCompletado ? '✓ Tema Avanzado' : (isEnProgreso ? 'En Progreso' : 'Pendiente')}
                          </span>
                          {!isEstudiante && espacio?.materia_id && (
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ fontSize: 10.5, padding: '2px 8px' }}
                              onClick={async () => {
                                const next = isCompletado ? 'EN_PROGRESO' : 'COMPLETADO';
                                await topicTrackerAPI.actualizarTema(espacio.materia_id, tema.id, { estado: next });
                                loadData();
                              }}
                            >
                              {isCompletado ? 'Reabrir' : 'Marcar Avanzado'}
                            </button>
                          )}
                        </div>
                      </div>

                      {tema.descripcion && (
                        <p style={{ fontSize: 12.5, color: '#475569', margin: '8px 0 0', lineHeight: 1.45 }}>
                          {tema.descripcion}
                        </p>
                      )}

                      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {tema.tiene_documento && (
                            <span style={{
                              fontSize: 11, fontWeight: 600, background: '#EFF6FF', color: '#1D4ED8',
                              padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4
                            }}>
                              <FileText size={11} /> Documento analizado
                            </span>
                          )}
                          {(tema.fecha_inicio || tema.fecha_fin) && (
                            <span style={{ fontSize: 11, color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Calendar size={11} />
                              {tema.fecha_inicio ? `Inicio: ${tema.fecha_inicio}` : ''}
                              {tema.fecha_inicio && tema.fecha_fin ? ' · ' : ''}
                              {tema.fecha_fin ? `Finalizado: ${tema.fecha_fin}` : ''}
                            </span>
                          )}
                        </div>

                        {isEstudiante && tema.tiene_practica && tema.practica_id && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setPracticaActiva(tema.practica_id)}
                            style={{ background: '#4F46E5', fontSize: 11.5, padding: '5px 12px', fontWeight: 700 }}
                          >
                            <Play size={11} fill="#FFFFFF" /> Rendir Cuestionario IA ({tema.practica_total_preguntas || 5} preg.)
                          </button>
                        )}

                        {!isEstudiante && tema.tiene_practica && (
                          <span style={{
                            fontSize: 11, fontWeight: 700, background: '#ECFDF5', color: '#065F46',
                            padding: '4px 10px', borderRadius: 8, border: '1px solid #A7F3D0',
                            display: 'inline-flex', alignItems: 'center', gap: 5
                          }}>
                            <Sparkles size={11} color="#059669" /> Cuestionario IA publicado ({tema.practica_total_preguntas || 5} preg.)
                          </span>
                        )}

                        {!isEstudiante && !tema.tiene_practica && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={generandoTemaId === tema.id}
                            onClick={async () => {
                              setGenerandoTemaId(tema.id);
                              try {
                                const res = await aiPracticeAPI.generarPracticaTema(tema.id, { cantidad: 5, dificultad: 'INTERMEDIO' });
                                showToastBanner(`✨ Cuestionario IA generado para "${tema.titulo}" (${res.total_preguntas} preguntas).`);
                                loadData();
                              } catch (err) {
                                showToastBanner(err.message || 'No se pudo generar el cuestionario IA.', 'error');
                              } finally {
                                setGenerandoTemaId(null);
                              }
                            }}
                            style={{ fontSize: 11, borderColor: '#C7D2FE', color: '#4338CA' }}
                          >
                            <Sparkles size={11} /> {generandoTemaId === tema.id ? 'Generando...' : 'Generar Cuestionario IA'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sección 2: Materiales y Contenidos Subidos */}
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={16} color="#059669" /> Contenidos y Materiales de Apoyo
                </h3>
                <p style={{ fontSize: 12, color: '#64748B', margin: '2px 0 0' }}>
                  Documentos, guías de estudio y enlaces compartidos por el docente
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, background: '#ECFDF5', color: '#065F46', padding: '4px 10px', borderRadius: 12 }}>
                  {recursos.length} {recursos.length === 1 ? 'material' : 'materiales'}
                </span>
                {!isEstudiante && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowAddRecurso(true)}
                    style={{ background: '#059669', fontSize: 11.5, padding: '4px 10px' }}
                  >
                    <Plus size={12} /> Subir Contenido
                  </button>
                )}
              </div>
            </div>

            {recursos.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Sin materiales subidos aún"
                description="Cuando el profesor suba guías, diapositivas o enlaces de lectura, aparecerán aquí."
              />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                {recursos.map(rec => (
                  <div key={rec.id} style={{
                    border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px 14px',
                    background: '#F8FAFC', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8
                  }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>{rec.titulo}</div>
                      {rec.descripcion && (
                        <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4 }}>{rec.descripcion}</div>
                      )}
                    </div>
                    {(rec.archivo_url || rec.enlace_url) && (
                      <a
                        href={rec.archivo_url || rec.enlace_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: 12, fontWeight: 700, color: '#1E3A8A',
                          textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4
                        }}
                      >
                        <FileText size={12} /> Abrir / Descargar
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Tareas tab: ESTUDIANTE VIEW ── */}
      {activeTab === 'tareas' && isEstudiante && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tareas.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Sin tareas publicadas" description="El docente aún no ha publicado tareas en este espacio." />
          ) : (
            tareas.map(tarea => {
              const badge = getEstadoBadge(tarea.estado_estudiante, tarea.esta_vencida);
              const miEntrega = tarea.mi_entrega;
              const cal = miEntrega?.calificacion;
              const yaEntrego = !!miEntrega;

              return (
                <div key={tarea.id} style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', background: '#FFF' }}>
                  <div style={{ padding: '16px 18px' }}>
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: '#0F172A' }}>{tarea.titulo}</span>
                          <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 12, background: badge.bg, color: badge.color }}>
                            {badge.label}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#64748B', flexWrap: 'wrap' }}>
                          <span><Calendar size={11} style={{ verticalAlign: 'middle' }} /> Límite: {new Date(tarea.fecha_limite).toLocaleDateString()}</span>
                          <span><FileText size={11} style={{ verticalAlign: 'middle' }} /> {tarea.puntaje_maximo} pts</span>
                        </div>
                      </div>

                      {/* Action button */}
                      <div style={{ flexShrink: 0 }}>
                        {tarea.esta_vencida && !yaEntrego ? (
                          <span style={{ fontSize: 11, color: '#991B1B', fontWeight: 600 }}>Vencida</span>
                        ) : (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => setSubmitTarea(tarea)}
                            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                          >
                            {yaEntrego ? <><Check size={13} /> Actualizar</> : <><Upload size={13} /> Entregar</>}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Description */}
                    {tarea.descripcion && (
                      <p style={{ fontSize: 12.5, color: '#475569', background: '#F8FAFC', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
                        {tarea.descripcion}
                      </p>
                    )}

                    {/* Materials */}
                    {tarea.materiales?.length > 0 && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        {tarea.materiales.map(mat => (
                          <a
                            key={mat.id}
                            href={mat.archivo_url?.startsWith('http') ? mat.archivo_url : `http://localhost:8000${mat.archivo_url}`}
                            target="_blank" rel="noreferrer"
                            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 20, fontSize: 11, color: '#1E3A8A', textDecoration: 'none', fontWeight: 600 }}
                          >
                            <FileText size={12} />{mat.nombre}
                          </a>
                        ))}
                      </div>
                    )}

                    {/* My submission info */}
                    {miEntrega && (
                      <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 6, padding: '10px 14px', marginBottom: 10 }}>
                        <div style={{ fontWeight: 600, color: '#16A34A', fontSize: 12, marginBottom: 4 }}>✓ Entrega registrada</div>
                        <div style={{ fontSize: 11.5, color: '#475569' }}>
                          Archivo: <strong>{miEntrega.archivo_nombre}</strong> · {new Date(miEntrega.fecha_entrega).toLocaleString()}
                        </div>
                        {miEntrega.observaciones && (
                          <div style={{ fontSize: 11.5, color: '#64748B', fontStyle: 'italic', marginTop: 4 }}>"{miEntrega.observaciones}"</div>
                        )}
                      </div>
                    )}

                    {/* Grade */}
                    {cal && (
                      <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 6, padding: '10px 14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 600, fontSize: 12.5, color: '#0F172A' }}>Calificación</span>
                          <span style={{ fontSize: 20, fontWeight: 800, color: getNoteColor(cal.nota) }}>
                            {cal.nota}<span style={{ fontSize: 12, fontWeight: 400, color: '#64748B' }}>/{tarea.puntaje_maximo}</span>
                          </span>
                        </div>
                        {cal.retroalimentacion && (
                          <div style={{ borderLeft: '3px solid #1E3A8A', paddingLeft: 10, fontSize: 12, color: '#475569', marginTop: 8 }}>
                            💬 {typeof cal.retroalimentacion === 'string' ? cal.retroalimentacion : (cal.retroalimentacion?.comentario || 'Retroalimentación registrada')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── Tareas tab: DOCENTE VIEW ── */}
      {activeTab === 'tareas' && !isEstudiante && (
        <>
      {tareas.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Sin tareas en este espacio"
          description="Crea la primera tarea con el botón 'Nueva tarea' de arriba."
          action={<button className="btn btn-primary" onClick={() => setShowCrearTarea(true)}><Plus size={14} /> Nueva tarea</button>}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tareas.map(tarea => {
            const badgeStyle = getBadgeStyle(tarea.estado, tarea.esta_vencida);
            const pendientes = Array.isArray(tarea.entregas) ? tarea.entregas.filter(e => !e?.calificacion).length : 0;
            const vistaActiva = vistaExpandida[tarea.id];

            return (
              <div key={tarea.id} style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden', background: '#FFF' }}>
                {/* Task header */}
                <div style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>{tarea.titulo}</span>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 12, ...badgeStyle }}>
                          {tarea.esta_vencida ? 'Vencida' : tarea.estado}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#64748B', flexWrap: 'wrap' }}>
                        <span><Calendar size={11} style={{ verticalAlign: 'middle' }} /> Límite: {tarea.fecha_limite}</span>
                        <span><FileText size={11} style={{ verticalAlign: 'middle' }} /> {tarea.puntaje_maximo} pts</span>
                        <span style={{ color: '#1E3A8A', fontWeight: 600 }}>
                          {tarea.total_entregas} entregaron
                        </span>
                        {pendientes > 0 && (
                          <span style={{ color: '#D97706', fontWeight: 600 }}>
                            {pendientes} por calificar
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Attached Materials */}
                  {tarea.materiales && tarea.materiales.length > 0 && (
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                      {tarea.materiales.map(mat => (
                        <a
                          key={mat.id}
                          href={mat.url.startsWith('http') ? mat.url : `http://localhost:8000${mat.url}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            padding: '4px 10px', background: '#EFF6FF',
                            border: '1px solid #BFDBFE', borderRadius: 20,
                            fontSize: 11, color: '#1E3A8A', textDecoration: 'none',
                            fontWeight: 600,
                          }}
                        >
                          <FileText size={12} />
                          {mat.nombre} ({mat.tamano})
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Action buttons — always visible inside the task */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className={`btn btn-sm ${vistaActiva === 'entregas' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => toggleVista(tarea.id, 'entregas')}
                    >
                      <ClipboardList size={13} />
                      Ver entregas ({tarea.total_entregas})
                      {vistaActiva === 'entregas' ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                    <button
                      className={`btn btn-sm ${vistaActiva === 'reporte' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => toggleVista(tarea.id, 'reporte')}
                    >
                      <BarChart2 size={13} />
                      Reporte alumnos
                      {vistaActiva === 'reporte' ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </button>
                  </div>
                </div>

                {/* Expandable: entregas */}
                {vistaActiva === 'entregas' && (
                  <EntregasTarea tarea={tarea} onCalificar={setGradingEntrega} />
                )}

                {/* Expandable: reporte */}
                {vistaActiva === 'reporte' && (
                  <ReporteTarea tarea={tarea} />
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* ── Estudiantes tab ── */}
      {activeTab === 'estudiantes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {estudiantes.length === 0 ? (
            <EmptyState icon={Users} title="Sin estudiantes" description="Comparte el código de invitación para que los estudiantes se unan." />
          ) : (
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
              {/* Table header */}
              <div style={{ background: '#0F1E3D', color: 'white', padding: '10px 18px', display: 'grid', gridTemplateColumns: '2fr ' + (tareas.map(() => '1fr').join(' ')) + ' 120px', gap: 8, fontSize: 11, fontWeight: 700, alignItems: 'center' }}>
                <span>ESTUDIANTE</span>
                {tareas.map(t => (
                  <span key={t.id} style={{ textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={t.titulo}>
                    {t.titulo.slice(0, 12)}{t.titulo.length > 12 ? '…' : ''}
                  </span>
                ))}
                <span style={{ textAlign: 'center' }}>ACCIONES</span>
              </div>

              {/* Student rows */}
              {estudiantes.map((est, idx) => (
                <div key={est.id} style={{
                  padding: '12px 18px',
                  display: 'grid',
                  gridTemplateColumns: '2fr ' + (tareas.map(() => '1fr').join(' ')) + ' 120px',
                  gap: 8,
                  alignItems: 'center',
                  borderBottom: idx < estudiantes.length - 1 ? '1px solid #F1F5F9' : 'none',
                  background: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                }}>
                  {/* Student info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#5B5FC7', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                      {est.nombre?.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#0F172A' }}>{est.nombre}</div>
                      <div style={{ fontSize: 10, color: '#94A3B8' }}>RU: {est.ru}</div>
                    </div>
                  </div>

                  {/* Participation per task */}
                  {tareas.map(tarea => {
                    const part = tarea.participacion?.find(p => p.estudiante_id === est.id);
                    const entrego = part?.entrego;
                    const cal = part?.calificacion;
                    return (
                      <div key={tarea.id} style={{ textAlign: 'center' }}>
                        {entrego ? (
                          <div>
                            <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: 10, fontWeight: 700, background: '#DCFCE7', color: '#166534' }}>✓ Entregó</span>
                            {cal && <div style={{ fontSize: 10, color: '#166534', marginTop: 2, fontWeight: 700 }}>{cal.nota}/100</div>}
                          </div>
                        ) : (
                          <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: 10, fontWeight: 700, background: '#FEE2E2', color: '#991B1B' }}>✗ Falta</span>
                        )}
                      </div>
                    );
                  })}

                  {/* Report action button */}
                  <div style={{ textAlign: 'center' }}>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: 11, padding: '4px 8px', width: '100%', justifyContent: 'center' }}
                      onClick={() => setReportStudent({
                        id: est.id,
                        nombre_completo: est.nombre,
                        email: est.email || `${est.nombre.toLowerCase().replace(/\s+/g, '')}@estudiante.com`,
                        matricula: est.ru || `EST-${est.id}`,
                        tareas_asignadas: tareas.length,
                        tareas_entregadas: tareas.filter(t => t.participacion?.some(p => p.estudiante_id === est.id && p.entrego)).length,
                        tareas_pendientes: tareas.filter(t => !t.participacion?.some(p => p.estudiante_id === est.id && p.entrego)).length,
                        porcentaje_cumplimiento: Math.round((tareas.filter(t => t.participacion?.some(p => p.estudiante_id === est.id && p.entrego)).length / (tareas.length || 1)) * 100),
                        promedio: 0,
                        estado_academico: 'Activo'
                      })}
                    >
                      <Send size={11} /> Reporte
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Muro de Avisos y Consultas por Materia (Alternativa a WhatsApp) ── */}
      {activeTab === 'muro' && (
        <MuroMateria
          espacioId={espacioId}
          userRole={user?.rol}
          currentUserId={user?.id}
        />
      )}

      {/* Grade modal */}
      {gradingEntrega && (
        <Modal open={true} onClose={() => setGradingEntrega(null)} title="Evaluación y Retroalimentación Pedagógica">
          <GradeSubmissionModal
            entrega={gradingEntrega}
            onClose={() => setGradingEntrega(null)}
            onSuccess={() => { setGradingEntrega(null); loadData(); }}
          />
        </Modal>
      )}

      {/* Crear tarea modal */}
      <Modal open={showCrearTarea} onClose={() => setShowCrearTarea(false)} title="Nueva tarea en este espacio">
        <FormCrearTarea
          espacioId={espacioId}
          onClose={() => setShowCrearTarea(false)}
          onSaved={loadData}
        />
      </Modal>

      {/* Student: Submit task modal */}
      {submitTarea && (
        <Modal open={true} onClose={() => setSubmitTarea(null)} title={submitTarea.mi_entrega ? 'Actualizar entrega' : 'Entregar tarea'}>
          <SubmitTaskForm
            tarea={{
              ...submitTarea,
              materia: submitTarea.espacio_nombre,
              docente: submitTarea.docente_nombre,
            }}
            existingEntrega={submitTarea.mi_entrega}
            onSuccess={() => { setSubmitTarea(null); loadData(); }}
            onCancel={() => setSubmitTarea(null)}
          />
        </Modal>
      )}

      {/* Teacher: Send Report Modal */}
      {reportStudent && (
        <Modal open={true} onClose={() => setReportStudent(null)} title={`📊 Enviar Reporte Académico — ${reportStudent.nombre_completo}`}>
          <SendReportModal
            student={reportStudent}
            onClose={() => setReportStudent(null)}
          />
        </Modal>
      )}

      {/* Teacher: Agregar Tema Avanzado Modal */}
      {showAddTema && (
        <Modal open={true} onClose={() => { if (!submittingModal) { setShowAddTema(false); setModalError(''); } }} title="Registrar Tema y Generar Evaluación IA">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!formTema.titulo.trim() || !espacio?.materia_id) return;
            if (archivoTema && archivoTema.size > 15 * 1024 * 1024) {
              setModalError('El archivo supera 15 MB. Sube un PDF/Word más liviano (< 15 MB).');
              return;
            }
            setSubmittingModal(true);
            setModalError('');
            try {
              const autoGen = formTema.auto_generar_ia ?? (formTema.estado === 'COMPLETADO' || !!archivoTema);
              let payload = { ...formTema, auto_generar_ia: autoGen };
              if (archivoTema) {
                const fd = new FormData();
                fd.append('titulo', formTema.titulo);
                fd.append('unidad', formTema.unidad);
                fd.append('descripcion', formTema.descripcion);
                fd.append('estado', formTema.estado);
                fd.append('auto_generar_ia', autoGen ? 'true' : 'false');
                fd.append('archivo', archivoTema);
                payload = fd;
              }
              const created = await topicTrackerAPI.crearTema(espacio.materia_id, payload);
              setShowAddTema(false);
              setFormTema({ titulo: '', unidad: '', descripcion: '', estado: 'COMPLETADO', auto_generar_ia: true });
              setArchivoTema(null);
              if (created?.archivo_sin_texto) {
                showToastBanner(`⚠ Tema "${created.titulo}" guardado, pero el archivo no tuvo texto legible (.doc antiguo o PDF escaneado). Usa .docx, PDF con texto o .txt.`, 'warning');
              } else if (created?.tiene_practica) {
                showToastBanner(`✨ Tema "${created.titulo}" guardado y cuestionario IA publicado (${created.practica_total_preguntas || 5} preguntas) para ${created.total_estudiantes ?? 0} estudiantes.`);
              } else {
                showToastBanner(`✓ Tema "${created?.titulo || formTema.titulo}" guardado.`);
              }
              loadData();
            } catch (err) {
              setModalError(err.message || 'Error guardando tema.');
            } finally {
              setSubmittingModal(false);
            }
          }}>
            {modalError && <Alert type="error" onClose={() => setModalError('')}>{modalError}</Alert>}
            <div className="form-group">
              <label className="form-label">Unidad / Bloque</label>
              <input className="form-control" placeholder="Ej: Unidad 3: Dinámica" value={formTema.unidad} onChange={e => setFormTema(p => ({ ...p, unidad: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Título del Tema <span className="required">*</span></label>
              <input className="form-control" placeholder="Ej: Leyes de Newton y Fricción" value={formTema.titulo} onChange={e => setFormTema(p => ({ ...p, titulo: e.target.value }))} required />
            </div>
            <div className="form-group">
              <label className="form-label">Documento del Tema (Word .docx, PDF o TXT)</label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                className="form-control"
                onChange={e => {
                  const f = e.target.files?.[0] || null;
                  setModalError('');
                  setArchivoTema(f);
                  if (f) setFormTema(p => ({ ...p, auto_generar_ia: true }));
                }}
                style={{ padding: '6px 10px', fontSize: 12 }}
              />
              {archivoTema && (
                <div style={{ fontSize: 11, color: archivoTema.size > 15 * 1024 * 1024 ? '#DC2626' : '#059669', marginTop: 4, fontWeight: 600 }}>
                  {archivoTema.size > 15 * 1024 * 1024
                    ? `✕ Archivo demasiado grande (${(archivoTema.size / (1024 * 1024)).toFixed(1)} MB). Máximo 15 MB.`
                    : `✓ Archivo listo: ${archivoTema.name}`}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Descripción / Resumen</label>
              <textarea className="form-control" rows={3} placeholder="Contenidos abordados en clase..." value={formTema.descripcion} onChange={e => setFormTema(p => ({ ...p, descripcion: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Estado</label>
              <select className="form-control" value={formTema.estado} onChange={e => setFormTema(p => ({ ...p, estado: e.target.value, auto_generar_ia: e.target.value === 'COMPLETADO' ? true : p.auto_generar_ia }))}>
                <option value="COMPLETADO">Terminado (Generar Evaluación IA automáticamente)</option>
                <option value="EN_PROGRESO">En Progreso</option>
                <option value="PENDIENTE">Pendiente</option>
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#1E3A8A', cursor: 'pointer', marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={!!formTema.auto_generar_ia}
                onChange={e => setFormTema(p => ({ ...p, auto_generar_ia: e.target.checked }))}
              />
              Generar y publicar cuestionario IA automáticamente para los estudiantes
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" disabled={submittingModal} onClick={() => { setShowAddTema(false); setModalError(''); }}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={submittingModal} style={{ background: '#1E3A8A' }}>
                {submittingModal ? 'Analizando y generando...' : 'Guardar Tema'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Teacher: Subir Contenido / Material Modal */}
      {showAddRecurso && (
        <Modal open={true} onClose={() => { if (!submittingModal) { setShowAddRecurso(false); setModalError(''); } }} title="Subir Contenido (Word / PDF) y Generar Evaluación IA">
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!formRecurso.titulo.trim()) return;
            if (archivoRecurso && archivoRecurso.size > 15 * 1024 * 1024) {
              setModalError('El archivo supera 15 MB. Sube un PDF/Word más liviano (< 15 MB).');
              return;
            }
            setSubmittingModal(true);
            setModalError('');
            try {
              let payload = formRecurso;
              if (archivoRecurso) {
                const fd = new FormData();
                fd.append('titulo', formRecurso.titulo);
                fd.append('descripcion', formRecurso.descripcion);
                fd.append('enlace_url', formRecurso.enlace_url);
                fd.append('tipo', formRecurso.tipo);
                fd.append('terminado', formRecurso.terminado ? 'true' : 'false');
                fd.append('archivo', archivoRecurso);
                payload = fd;
              }
              const res = await recursosAPI.create(espacioId, payload);
              setShowAddRecurso(false);
              setFormRecurso({ titulo: '', descripcion: '', enlace_url: '', tipo: 'PDF', terminado: true });
              setArchivoRecurso(null);
              if (res?.archivo_sin_texto) {
                showToastBanner(`⚠ Contenido subido, pero no se pudo extraer texto legible del archivo (.doc antiguo o PDF escaneado). Usa .docx o PDF con texto para mejores preguntas.`, 'warning');
              } else if (res?.practica_generada) {
                showToastBanner(`✨ Contenido publicado (${res.documento_chars || 0} caracteres leídos) y cuestionario IA generado con ${res.practica_total_preguntas || 5} preguntas para ${res.total_estudiantes ?? 0} estudiantes.`);
              } else {
                showToastBanner(`✓ Contenido "${res?.titulo || formRecurso.titulo}" publicado en el aula.`);
              }
              loadData();
            } catch (err) {
              setModalError(err.message || 'Error publicando contenido.');
            } finally {
              setSubmittingModal(false);
            }
          }}>
            {modalError && <Alert type="error" onClose={() => setModalError('')}>{modalError}</Alert>}
            <div className="form-group">
              <label className="form-label">Título del Contenido <span className="required">*</span></label>
              <input className="form-control" placeholder="Ej: Guía de Ejercicios Resueltos" value={formRecurso.titulo} onChange={e => setFormRecurso(p => ({ ...p, titulo: e.target.value }))} required />
            </div>
            <div className="form-group">
              <label className="form-label">Subir Archivo Word (.docx) o PDF (.pdf)</label>
              <input type="file" accept=".pdf,.doc,.docx,.txt" className="form-control" onChange={e => { setModalError(''); setArchivoRecurso(e.target.files?.[0] || null); }} style={{ padding: '6px 10px', fontSize: 12 }} />
              {archivoRecurso && (
                <div style={{ fontSize: 11, color: archivoRecurso.size > 15 * 1024 * 1024 ? '#DC2626' : '#059669', marginTop: 4, fontWeight: 600 }}>
                  {archivoRecurso.size > 15 * 1024 * 1024
                    ? `✕ Archivo demasiado grande (${(archivoRecurso.size / (1024 * 1024)).toFixed(1)} MB). Máximo 15 MB.`
                    : `✓ Documento seleccionado: ${archivoRecurso.name}`}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Descripción</label>
              <textarea className="form-control" rows={2} placeholder="Indicaciones o contenido de estudio..." value={formRecurso.descripcion} onChange={e => setFormRecurso(p => ({ ...p, descripcion: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">O Enlace / URL externo (opcional)</label>
              <input className="form-control" placeholder="https://..." value={formRecurso.enlace_url} onChange={e => setFormRecurso(p => ({ ...p, enlace_url: e.target.value }))} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: '#1E3A8A', cursor: 'pointer', marginBottom: 12 }}>
              <input
                type="checkbox"
                checked={formRecurso.terminado}
                onChange={e => setFormRecurso(p => ({ ...p, terminado: e.target.checked }))}
              />
              Marcar como terminado y generar evaluación IA automáticamente para el estudiante
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" disabled={submittingModal} onClick={() => { setShowAddRecurso(false); setModalError(''); }}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={submittingModal} style={{ background: '#059669' }}>
                {submittingModal ? 'Subiendo y generando...' : 'Publicar Contenido'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Student: Simulador de Cuestionario IA dentro del Espacio */}
      {practicaActiva && (
        <ExamSimulatorRunner
          practicaId={practicaActiva}
          onClose={() => {
            setPracticaActiva(null);
            loadData();
          }}
          onCompleted={(res) => {
            window.dispatchEvent(new CustomEvent('edusmart:notifs-updated'));
            showToastBanner(`¡Cuestionario IA completado con nota de ${res?.puntaje ?? 0}/100!`);
          }}
        />
      )}
    </div>
  );
}
