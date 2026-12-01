import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ClipboardList, Plus, InboxIcon, Award, Users, BarChart2,
  Clock, CheckCircle, Search, Filter, Eye, Download, ChevronRight,
  Send, AlertTriangle, Paperclip, Calendar, FileSpreadsheet,
  BookOpen, CheckSquare, Square, Layers, Trash2, Edit3, X, TrendingUp,
  ChevronDown, ChevronUp, RefreshCw, EyeOff, Bell, ExternalLink, RotateCcw,
  Check, FileText, School, GraduationCap, Sparkles, Calculator, Target, Activity,
  ArrowUpRight, ArrowDownRight, History, Edit, FileCheck, CheckCheck, Compass, Upload
} from 'lucide-react';
import apiFetch, { teacherAPI, commonAPI, topicTrackerAPI, aiPracticeAPI, analisisNumericoAPI } from '../api';
import { Loading, EmptyState, Modal, Alert, ProgressBar, StatCard, MiniBarChart } from '../components';
import { formatDate, formatDateTime, getNoteColor, getPriorityBadge, getTaskBadge } from '../utils';
import RubricaEditor from '../components/RubricaEditor';

function getCurrentTrimestre() {
  const m = new Date().getMonth() + 1;
  if (m <= 5) return '1';
  if (m <= 8) return '2';
  return '3';
}

// ============================================================
// MODAL: GRADE SUBMISSION (CALIFICAR ENTREGA)
// ============================================================
export function GradeSubmissionModal({ entrega, onClose, onSuccess }) {
  const calificacionId = entrega?.calificacion?.id ?? entrega?.calificacion_id ?? null;
  const initialNota = entrega?.calificacion?.nota ?? entrega?.nota ?? '';
  const initialRetro = (() => {
    const r = entrega?.calificacion?.retroalimentacion ?? entrega?.retroalimentacion;
    if (!r) return '';
    return typeof r === 'object' ? (r.comentario || '') : String(r);
  })();
  const isEditing = initialNota !== null && initialNota !== undefined && initialNota !== '';
  const [nota, setNota] = useState(isEditing ? String(initialNota) : '');
  const [retro, setRetro] = useState(initialRetro);
  const [motivo, setMotivo] = useState(isEditing ? 'Corrección y reevaluación docente' : 'Calificación inicial de actividad');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedData, setSavedData] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const val = parseFloat(nota);
    if (isNaN(val) || val < 0 || val > 100) {
      setError('La calificación debe ser un valor numérico entre 0 y 100.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const motivoClean = (motivo || '').trim().slice(0, 500) || (isEditing ? 'Corrección y reevaluación docente' : 'Calificación inicial de actividad');
      let res;
      if (isEditing && calificacionId) {
        res = await teacherAPI.editarCalificacion(calificacionId, {
          nota: val,
          retroalimentacion: retro,
          motivo: motivoClean
        });
      } else {
        res = await teacherAPI.gradeSubmission(entrega.entrega_id || entrega.id, {
          nota: val,
          retroalimentacion: retro,
          motivo: motivoClean
        });
      }
      const updatedPayload = {
        ...(res || {}),
        nota: val,
        retroalimentacion: retro,
        motivo: motivoClean,
        calificacion_id: res?.id || res?.calificacion?.id || calificacionId,
        entrega_id: entrega.entrega_id || entrega.id
      };
      setSavedData(updatedPayload);
      onSuccess?.(updatedPayload);
      setTimeout(() => {
        onClose?.();
      }, 750);
    } catch (err) {
      setError(err.message || 'Error al guardar la calificación.');
    } finally {
      setLoading(false);
    }
  };

  if (savedData) {
    return (
      <div style={{ textAlign: 'center', padding: '24px 10px' }}>
        <div style={{
          width: 52, height: 52, backgroundColor: '#D1FAE5',
          borderRadius: '50%', color: '#059669', display: 'flex',
          alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px'
        }}>
          <CheckCircle size={28} />
        </div>
        <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#065F46', marginBottom: 6 }}>
          {isEditing ? 'Calificación Corregida y Sincronizada' : 'Calificación Guardada Exitosamente'}
        </h3>
        <p style={{ color: '#475569', fontSize: '13px', lineHeight: 1.5, margin: '0 0 10px' }}>
          La nota <strong>{nota}/100</strong> se guardó en la base de datos.<br />
          {savedData?.promedio_materia != null && (
            <>Promedio materia: <strong>{savedData.promedio_materia}/100</strong> · Promedio general: <strong>{savedData.promedio_general}/100</strong></>
          )}
          {savedData?.promedio_materia == null && 'Se recalculó automáticamente el promedio de la materia y el boletín trimestral.'}
        </p>
        <div style={{ fontSize: 11.5, color: '#059669', fontWeight: 700, background: '#ECFDF5', padding: '4px 12px', borderRadius: 20, display: 'inline-block' }}>
          ✓ Historial de auditoría registrado
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      {/* Student & Submission summary */}
      <div style={{ background: '#FAF9F8', border: '1px solid #EDEBE9', borderRadius: '6px', padding: '12px 14px', marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1E293B' }}>{entrega.estudiante_nombre}</div>
          {isEditing && (
            <span style={{ fontSize: 11.5, fontWeight: 700, background: '#FEF3C7', color: '#B45309', padding: '2px 8px', borderRadius: 4, border: '1px solid #FDE68A' }}>
              Calificación actual: {initialNota}/100
            </span>
          )}
        </div>
        <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: 2 }}>
          Matrícula: {entrega.estudiante_matricula} · Tarea: <strong>{entrega.tarea_titulo}</strong>
        </div>
        <div style={{ fontSize: '12px', color: '#1E3A8A', fontWeight: 600, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Paperclip size={13} /> {entrega.archivo_nombre || 'documento_entrega.pdf'}
        </div>
        {entrega.observaciones && (
          <p style={{ fontSize: '11.5px', color: '#475569', marginTop: 8, fontStyle: 'italic', borderLeft: '3px solid #3B82F6', paddingLeft: 8 }}>
            Nota del alumno: "{entrega.observaciones}"
          </p>
        )}
      </div>

      <div className="form-group">
        <label className="form-label" style={{ fontWeight: 700 }}>
          Calificación (Escala 0 a 100) <span className="required">*</span>
        </label>
        <input
          className="form-control"
          type="number"
          min="0"
          max="100"
          step="0.5"
          placeholder="Ej: 95"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          autoFocus
          required
        />
      </div>

      <div className="form-group">
        <label className="form-label" style={{ fontWeight: 700 }}>
          Motivo de la calificación / modificación
        </label>
        <input
          className="form-control"
          type="text"
          maxLength={500}
          placeholder="Ej: Corrección de cálculo, revisión de informe adjunto, rúbrica reevaluada..."
          value={motivo}
          onChange={(e) => setMotivo(e.target.value.slice(0, 500))}
        />
        <span style={{ fontSize: 11, color: '#64748B' }}>Este motivo queda registrado en el historial oficial de auditoría.</span>
      </div>

      <div className="form-group">
        <label className="form-label" style={{ fontWeight: 700 }}>
          Retroalimentación formativa y observaciones pedagógicas
        </label>
        <textarea
          className="form-control"
          rows={3}
          placeholder="Escribe comentarios específicos, fortalezas del trabajo y aspectos a mejorar para el estudiante..."
          value={retro}
          onChange={(e) => setRetro(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: '#1E3A8A', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Award size={14} />
          {loading ? 'Guardando...' : (isEditing ? 'Guardar modificación' : 'Asignar calificación')}
        </button>
      </div>
    </form>
  );
}

// ============================================================
// MODAL: DEVOLVER ENTREGA PARA CORRECCION
// ============================================================
export function DevolverEntregaModal({ entrega, onClose, onSuccess }) {
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!motivo.trim()) {
      setError('Por favor indica las observaciones o motivo de la devolucion.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await teacherAPI.devolverSubmission(entrega.entrega_id || entrega.id, motivo);
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Error al devolver la entrega.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={true} onClose={onClose} title="Devolver Entrega para Correccion">
      <form onSubmit={handleSubmit}>
        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '12px 14px', marginBottom: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#92400E' }}>
            {entrega.estudiante_nombre} &bull; {entrega.tarea_titulo}
          </div>
          <div style={{ fontSize: 12, color: '#B45309', marginTop: 4 }}>
            Al devolver la entrega, el estudiante recibira una notificacion en su plataforma y podra enviar una nueva version corregida.
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">
            Motivo o instrucciones de correccion <span className="required">*</span>
          </label>
          <textarea
            className="form-control"
            rows={4}
            placeholder="Indica que aspectos debe corregir o completar el estudiante antes de volver a presentar..."
            value={motivo}
            onChange={e => setMotivo(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: '#D97706', borderColor: '#D97706' }}>
            <RotateCcw size={14} /> {loading ? 'Devolviendo...' : 'Confirmar y Devolver'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ============================================================
// MODAL: SEGUIMIENTO DE LECTURA Y QUIEN VIO LA TAREA
// ============================================================
export function TareaVistasModal({ tareaId, tareaTitulo, onClose, onGrading }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('todos');
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderMsg, setReminderMsg] = useState('');
  const [search, setSearch] = useState('');

  const loadData = useCallback(() => {
    setLoading(true);
    teacherAPI.taskViews(tareaId)
      .then(res => {
        setData(res);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [tareaId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSendReminder = async (tipo) => {
    setSendingReminder(true);
    setReminderMsg('');
    try {
      const res = await teacherAPI.sendViewsReminder(tareaId, { tipo });
      setReminderMsg(res.mensaje || 'Recordatorio enviado exitosamente a los estudiantes.');
      setTimeout(() => setReminderMsg(''), 4000);
    } catch (err) {
      setReminderMsg('Error al enviar recordatorio: ' + (err.message || 'Error'));
    } finally {
      setSendingReminder(false);
    }
  };

  const estudiantes = data?.estudiantes || [];
  const stats = data?.stats || {};
  const tarea = data?.tarea || {};

  const filteredEstudiantes = estudiantes.filter(est => {
    if (search && !est.nombre_completo.toLowerCase().includes(search.toLowerCase()) &&
        !est.matricula.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (tab === 'vieron') return est.ha_visto;
    if (tab === 'sin_ver') return !est.ha_visto;
    if (tab === 'entregaron') return est.ha_entregado;
    if (tab === 'pendientes') return !est.ha_entregado;
    return true;
  });

  return (
    <Modal open={true} onClose={onClose} title={`Seguimiento de Lectura: ${tarea.titulo || tareaTitulo || 'Tarea'}`}>
      {loading ? (
        <Loading text="Consultando visualizaciones y entregas de los estudiantes..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Header Info */}
          <div style={{
            background: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%)',
            borderRadius: 10, padding: '14px 18px', color: '#FFFFFF'
          }}>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#93C5FD', fontWeight: 700 }}>
              {tarea.colegio_nombre} &bull; {tarea.curso_nombre} &bull; {tarea.materia_nombre}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>
              {tarea.titulo}
            </div>
            <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#E2E8F0', marginTop: 8, flexWrap: 'wrap' }}>
              <span>Fecha limite: <strong>{tarea.fecha_limite || 'Sin limite'}</strong></span>
              <span>Puntaje maximo: <strong>{tarea.puntaje_maximo || 100} pts</strong></span>
            </div>
          </div>

          {/* KPI Stat Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#1E293B' }}>{stats.total_alumnos || 0}</div>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Total Alumnos</div>
            </div>
            <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#059669' }}>
                {stats.vieron || 0} <span style={{ fontSize: 12, fontWeight: 600 }}>({stats.porcentaje_visto || 0}%)</span>
              </div>
              <div style={{ fontSize: 11, color: '#047857', fontWeight: 600 }}>Vieron la tarea</div>
            </div>
            <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#DC2626' }}>{stats.sin_ver || 0}</div>
              <div style={{ fontSize: 11, color: '#B91C1C', fontWeight: 600 }}>No han visto</div>
            </div>
            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#2563EB' }}>{stats.entregaron || 0}</div>
              <div style={{ fontSize: 11, color: '#1D4ED8', fontWeight: 600 }}>Han entregado</div>
            </div>
          </div>

          {/* Quick Reminder Action Bar */}
          <div style={{
            background: '#F1F5F9', borderRadius: 8, padding: '10px 14px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Bell size={14} style={{ color: '#F59E0B' }} /> Recordatorios de tarea:
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-sm"
                style={{ background: '#DC2626', color: '#FFFFFF', fontSize: 11, padding: '4px 10px' }}
                disabled={sendingReminder || stats.sin_ver === 0}
                onClick={() => handleSendReminder('sin_ver')}
                title="Enviar notificacion a quienes aun no han abierto la tarea"
              >
                <EyeOff size={12} /> Notificar a quienes no la han visto ({stats.sin_ver || 0})
              </button>
              <button
                className="btn btn-sm"
                style={{ background: '#2563EB', color: '#FFFFFF', fontSize: 11, padding: '4px 10px' }}
                disabled={sendingReminder || stats.pendientes_entrega === 0}
                onClick={() => handleSendReminder('sin_entregar')}
                title="Enviar notificacion a quienes aun no han presentado su tarea"
              >
                <Clock size={12} /> Recordar pendientes de entrega ({stats.pendientes_entrega || 0})
              </button>
            </div>
          </div>

          {reminderMsg && (
            <Alert type={reminderMsg.includes('Error') ? 'error' : 'success'} onClose={() => setReminderMsg('')}>
              {reminderMsg}
            </Alert>
          )}

          {/* Filter Tabs and Search */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { id: 'todos', label: `Todos (${estudiantes.length})` },
                { id: 'vieron', label: `Vieron (${stats.vieron || 0})` },
                { id: 'sin_ver', label: `No vieron (${stats.sin_ver || 0})` },
                { id: 'entregaron', label: `Entregaron (${stats.entregaron || 0})` },
                { id: 'pendientes', label: `Sin entrega (${stats.pendientes_entrega || 0})` },
              ].map(t => (
                <button
                  key={t.id}
                  className={`btn btn-sm ${tab === t.id ? 'btn-primary' : 'btn-outline'}`}
                  style={{ fontSize: 11.5, padding: '4px 9px' }}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative', width: 200 }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                className="form-control"
                style={{ paddingLeft: 28, height: 30, fontSize: 12 }}
                placeholder="Filtrar alumno..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Students List */}
          <div style={{ maxHeight: 380, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 8 }}>
            {filteredEstudiantes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 10px', color: '#64748B', fontSize: 13 }}>
                No se encontraron estudiantes con este filtro.
              </div>
            ) : (
              <table className="table" style={{ margin: 0, fontSize: 12.5 }}>
                <thead style={{ background: '#F8FAFC', position: 'sticky', top: 0 }}>
                  <tr>
                    <th>Estudiante</th>
                    <th>Estado de Lectura</th>
                    <th>Estado de Entrega</th>
                    <th>Nota</th>
                    <th style={{ textAlign: 'center' }}>Accion</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEstudiantes.map(est => {
                    const initials = (est.nombre_completo || 'ES').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
                    return (
                      <tr key={est.estudiante_id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{
                              width: 28, height: 28, borderRadius: '50%',
                              background: '#3B82F6', color: '#FFFFFF',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 11, fontWeight: 700
                            }}>
                              {initials}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, color: '#0F172A' }}>{est.nombre_completo}</div>
                              <div style={{ fontSize: 10.5, color: '#64748B' }}>{est.matricula}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          {est.ha_visto ? (
                            <div>
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                                background: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0'
                              }}>
                                <Eye size={12} /> Visto
                              </span>
                              <div style={{ fontSize: 10.5, color: '#64748B', marginTop: 2 }}>
                                {est.fecha_primera_vista ? `1ra vista: ${est.fecha_primera_vista}` : ''}
                                {est.total_vistas > 1 ? ` (${est.total_vistas} veces)` : ''}
                              </div>
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                              background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA'
                            }}>
                              <EyeOff size={12} /> No ha visto la tarea
                            </span>
                          )}
                        </td>
                        <td>
                          {est.ha_entregado ? (
                            <div>
                              <span style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                                background: est.estado_entrega === 'CALIFICADO' ? '#ECFDF5' : est.estado_entrega === 'ATRASADO' ? '#FEF3C7' : '#EFF6FF',
                                color: est.estado_entrega === 'CALIFICADO' ? '#059669' : est.estado_entrega === 'ATRASADO' ? '#D97706' : '#2563EB',
                              }}>
                                <CheckCircle size={12} /> {est.estado_entrega === 'CALIFICADO' ? 'Calificada' : est.estado_entrega === 'ATRASADO' ? 'Entregada con retraso' : 'Entregada'}
                              </span>
                              {est.archivo_nombre && (
                                <div style={{ fontSize: 10.5, color: '#64748B', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Paperclip size={10} /> {est.archivo_nombre}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                              background: '#F1F5F9', color: '#64748B'
                            }}>
                              <Clock size={11} /> Sin entrega
                            </span>
                          )}
                        </td>
                        <td>
                          {est.nota !== null && est.nota !== undefined ? (
                            <span style={{ fontWeight: 800, fontSize: 13, color: getNoteColor(est.nota) }}>
                              {est.nota}/100
                            </span>
                          ) : (
                            <span style={{ color: '#94A3B8' }}>-</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {est.ha_entregado ? (
                            <>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ fontSize: 11, padding: '3px 8px' }}
                                onClick={() => {
                                  onClose();
                                  onGrading?.(est);
                                }}
                              >
                                <Award size={12} /> {est.nota !== null ? 'Modificar nota' : 'Calificar'}
                              </button>
                              {est.estado_entrega === 'CALIFICADO' && (
                                <button
                                  className="btn btn-outline btn-sm"
                                  style={{ fontSize: 11, padding: '3px 8px', marginLeft: 4, background: '#FDE68A', color: '#92400E', border: '1px solid #FCD34D' }}
                                  onClick={async () => {
                                    try {
                                      await teacherAPI.reabrirEntrega(est.entrega_id || est.id);
                                      loadData();
                                    } catch (e) {
                                      alert(e.message || 'Error al reabrir la entrega');
                                    }
                                  }}
                                >
                                  <RefreshCw size={12} /> Reabrir entrega
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              className="btn btn-sm"
                              style={{ fontSize: 11, padding: '3px 8px', background: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}
                              onClick={() => handleSendReminder('sin_entregar')}
                              title="Enviar recordatorio a este alumno"
                            >
                              <Send size={11} /> Recordar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ============================================================
// 1. GESTOR DE AVANCE DE TEMAS (TOPIC PROGRESS TRACKER)
// ============================================================

const ESTADO_CONFIG = {
  PENDIENTE:   { label: 'Pendiente',    color: '#64748B', bg: '#F1F5F9', dot: 'O', btn: 'Iniciar' },
  EN_PROGRESO: { label: 'En Progreso', color: '#D97706', bg: '#FEF3C7', dot: '~', btn: 'Completar' },
  COMPLETADO:  { label: 'Completado',  color: '#059669', bg: '#D1FAE5', dot: 'V', btn: 'Reabrir' },
};

const NEXT_STATE = {

  PENDIENTE: 'EN_PROGRESO',
  EN_PROGRESO: 'COMPLETADO',
  COMPLETADO: 'PENDIENTE',
};

function AddTemaModal({ materiaId, onClose, onCreated }) {
  const [form, setForm] = useState({ titulo: '', descripcion: '', unidad: '', orden: 0, estado: 'COMPLETADO' });
  const [archivo, setArchivo] = useState(null);
  const [generarIa, setGenerarIa] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const esDocAntiguo = archivo && archivo.name.toLowerCase().endsWith('.doc') && !archivo.name.toLowerCase().endsWith('.docx');
  const formatSize = (bytes) => {
    if (!bytes) return '';
    return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titulo.trim()) { setError('El Título es obligatorio.'); return; }
    if (archivo && archivo.size > 15 * 1024 * 1024) {
      setError('El archivo supera 15 MB. Sube un PDF/Word más liviano (< 15 MB) para evitar cortes de red.');
      return;
    }
    setLoading(true); setError('');
    try {
      let payload = form;
      if (archivo) {
        const fd = new FormData();
        fd.append('titulo', form.titulo);
        fd.append('descripcion', form.descripcion);
        fd.append('unidad', form.unidad);
        fd.append('orden', form.orden);
        fd.append('estado', form.estado);
        fd.append('auto_generar_ia', generarIa ? 'true' : 'false');
        fd.append('archivo', archivo);
        payload = fd;
      } else {
        payload = { ...form, auto_generar_ia: generarIa };
      }
      const created = await topicTrackerAPI.crearTema(materiaId, payload);
      onCreated(created);
      onClose();
    } catch (err) {
      setError(err.message || 'Error al crear el tema.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={true} onClose={onClose} title="Subir Contenido / Tema y Generar Evaluación IA">
      <form onSubmit={handleSubmit}>
        <div style={{
          background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: 8,
          padding: '10px 12px', marginBottom: 14, fontSize: 12, color: '#3730A3',
          display: 'flex', alignItems: 'flex-start', gap: 8
        }}>
          <Sparkles size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Sube un documento <strong>Word (.docx), PDF o TXT</strong> o describe tu tema. La IA analizará el contenido y publicará automáticamente el cuestionario en el perfil de tus estudiantes.
          </span>
        </div>
        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
        <div className="form-group">
          <label className="form-label">Título del Tema <span className="required">*</span></label>
          <input
            className="form-control" autoFocus
            placeholder="Ej: Algebra Lineal - Matrices y Determinantes"
            value={form.titulo}
            onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">Unidad / Bimestre</label>
            <input
              className="form-control"
              placeholder="Ej: Unidad 1"
              value={form.unidad}
              onChange={e => setForm(p => ({ ...p, unidad: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Estado del Tema</label>
            <select
              className="form-control"
              value={form.estado}
              onChange={e => {
                const nextEstado = e.target.value;
                setForm(p => ({ ...p, estado: nextEstado }));
                if (nextEstado === 'COMPLETADO') setGenerarIa(true);
              }}
            >
              <option value="COMPLETADO">Terminado (Generar Evaluación IA)</option>
              <option value="EN_PROGRESO">En Progreso</option>
              <option value="PENDIENTE">Pendiente</option>
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Documento del Tema (Word .docx, PDF o TXT)</label>
          <input
            type="file"
            accept=".pdf,.doc,.docx,.txt"
            className="form-control"
            onChange={e => {
              const file = e.target.files?.[0] || null;
              setError('');
              setArchivo(file);
              if (file) {
                if (file.size > 15 * 1024 * 1024) {
                  setError('El archivo supera 15 MB. Comprime el PDF o usa un archivo .docx/.txt.');
                }
                setGenerarIa(true);
              }
            }}
            style={{ padding: '6px 10px', fontSize: 12 }}
          />
          {archivo && (
            <div style={{ fontSize: 11, color: archivo.size > 15 * 1024 * 1024 ? '#DC2626' : esDocAntiguo ? '#B45309' : '#059669', marginTop: 4, fontWeight: 600 }}>
              {archivo.size > 15 * 1024 * 1024
                ? `✕ Archivo demasiado grande (${formatSize(archivo.size)}). Máximo recomendado: 15 MB.`
                : esDocAntiguo
                  ? `⚠ Archivo .doc antiguo seleccionado (${archivo.name}, ${formatSize(archivo.size)}). Se recomienda guardar como .docx o .pdf para extraer todo el texto.`
                  : `✓ Archivo listo para analizar con IA: ${archivo.name} (${formatSize(archivo.size)})`}
            </div>
          )}
        </div>
        <div className="form-group">
          <label className="form-label">Descripción / Contenido adicional (opcional)</label>
          <textarea
            className="form-control" rows={3}
            placeholder="Describe qué abarca este tema, competencias esperadas..."
            value={form.descripcion}
            onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))}
          />
        </div>
        <label style={{
          display: 'flex', alignItems: 'center', gap: 8, fontSize: 12,
          fontWeight: 600, color: '#3730A3', cursor: 'pointer', marginBottom: 4
        }}>
          <input
            type="checkbox"
            checked={generarIa}
            onChange={e => setGenerarIa(e.target.checked)}
          />
          Generar y publicar cuestionario con IA automáticamente en el perfil de los estudiantes
        </label>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ background: '#4338CA' }}>
            <Sparkles size={14} /> {loading ? 'Analizando y generando...' : (generarIa ? 'Guardar y Generar IA' : 'Guardar Tema')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TeacherTasksView({ onNavigate, onOpenCreate, refreshKey = 0 }) {
  // Tasks Data state (Gestión de Tareas Docentes)
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [taskSearch, setTaskSearch] = useState('');
  const [taskFilter, setTaskFilter] = useState('todas'); // Por defecto 'todas'

  // Filtros de jerarquía académica para Tareas
  const [filterColegioId, setFilterColegioId] = useState('TODOS');
  const [filterCursoId, setFilterCursoId]     = useState('TODOS');
  const [filterMateriaId, setFilterMateriaId] = useState('TODOS');

  // Estructura para TeamsHierarchyLeftRail
  const [estructura, setEstructura] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadTasks = () => {
    setLoadingTasks(true);
    teacherAPI.tasks()
      .then(res => setTasks(Array.isArray(res) ? res : []))
      .catch(console.error)
      .finally(() => setLoadingTasks(false));
  };

  useEffect(() => {
    loadTasks();
    topicTrackerAPI.materiasConTemas()
      .then(data => setEstructura(data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (refreshKey > 0) {
      loadTasks();
    }
  }, [refreshKey]);

  // Filtered tasks — including hierarchy filters
  const filteredTasks = tasks.filter(t => {
    // Status filter
    if (taskFilter === 'activas' && t.esta_vencida) return false;
    if (taskFilter === 'pendientes_calificar' && (t.pendientes_calificacion || 0) === 0) return false;
    if (taskFilter === 'vencidas' && !t.esta_vencida) return false;

    // Hierarchy filters
    if (filterColegioId !== 'TODOS' && t.colegio_id && String(t.colegio_id) !== String(filterColegioId)) return false;
    if (filterCursoId !== 'TODOS' && t.curso_id && String(t.curso_id) !== String(filterCursoId)) return false;
    if (filterMateriaId !== 'TODOS' && t.materia_id && String(t.materia_id) !== String(filterMateriaId)) return false;

    // Text search
    const matchSearch = !taskSearch ||
      t.titulo?.toLowerCase().includes(taskSearch.toLowerCase()) ||
      t.materia?.toLowerCase().includes(taskSearch.toLowerCase()) ||
      t.curso_nombre?.toLowerCase().includes(taskSearch.toLowerCase()) ||
      t.colegio_nombre?.toLowerCase().includes(taskSearch.toLowerCase());
    return matchSearch;
  });

  // Derived selectors for filter bar (from estructura)
  const filterColegios = estructura;
  const filterCursos = useMemo(() => {
    if (filterColegioId === 'TODOS') return [];
    const c = filterColegios.find(x => String(x.colegio_id) === String(filterColegioId));
    return c ? c.cursos : [];
  }, [filterColegios, filterColegioId]);
  const filterMaterias = useMemo(() => {
    if (filterCursoId === 'TODOS') return [];
    const c = filterCursos.find(x => String(x.curso_id) === String(filterCursoId));
    return c ? c.materias : [];
  }, [filterCursos, filterCursoId]);

  // 
  // Render
  // 
  if (loading) return <Loading text="Cargando estructura académica..." />;

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', background: '#F8FAFC', flexWrap: 'wrap' }}>
      <TeamsHierarchyLeftRail
        colegios={estructura}
        selectedMateriaId={filterMateriaId === 'TODOS' ? 'TODAS' : filterMateriaId}
        allowAll={true}
        onSelectAll={() => {
          setFilterColegioId('TODOS');
          setFilterCursoId('TODOS');
          setFilterMateriaId('TODOS');
        }}
        selectCombo={(colId, curId, matId) => {
          setFilterColegioId(String(colId));
          setFilterCursoId(String(curId));
          setFilterMateriaId(String(matId));
        }}
      />
      <div className="page-container" style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', margin: '0 0 4px 0' }}>
                Gestión de Tareas Docentes
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: 0 }}>
                Supervisa las actividades publicadas, revisa entregas de estudiantes y califica trabajos.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', width: 220 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#8A8886' }} />
                <input
                  className="form-control"
                  style={{ paddingLeft: 30, height: 34, fontSize: '12.5px' }}
                  placeholder="Buscar tarea..."
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                />
              </div>
              <button className="btn btn-secondary btn-sm" onClick={loadTasks} style={{ height: 34, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={13} /> Actualizar
              </button>
            </div>
          </div>

          {/* Filtros de estado de tarea estilo Microsoft Teams */}
          <div style={{
            display: 'flex', gap: 24, alignItems: 'center',
            borderBottom: '1px solid #E2E8F0', marginBottom: 18
          }}>
            {[
              { id: 'todas', label: `Todas (${tasks.length})` },
              { id: 'activas', label: `Activas (${tasks.filter(t => !t.esta_vencida).length})` },
              { id: 'pendientes_calificar', label: `Por calificar (${tasks.filter(t => (t.pendientes_calificacion || 0) > 0).length})` },
              { id: 'vencidas', label: `Vencidas (${tasks.filter(t => t.esta_vencida).length})` },
            ].map(tab => {
              const isActive = taskFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setTaskFilter(tab.id)}
                  style={{
                    background: 'none', border: 'none',
                    color: isActive ? '#1E3A8A' : '#64748B',
                    fontSize: '13.5px', fontWeight: isActive ? 700 : 500,
                    cursor: 'pointer', padding: '8px 2px 12px 2px',
                    position: 'relative', display: 'flex', alignItems: 'center', gap: 4,
                    transition: 'color 0.15s ease'
                  }}
                >
                  {tab.label}
                  {tab.id === 'vencidas' && tasks.some(t => t.esta_vencida) && (
                    <span style={{ color: '#DC2626', fontWeight: 800, fontSize: 13 }}>•</span>
                  )}
                  {isActive && (
                    <div style={{
                      position: 'absolute', bottom: -1, left: 0, right: 0,
                      height: 3, background: '#1E3A8A', borderRadius: '3px 3px 0 0'
                    }} />
                  )}
                </button>
              );
            })}
          </div>

          {loadingTasks ? (
            <div style={{ padding: 40, textAlign: 'center' }}>
              <RefreshCw size={24} style={{ color: '#94A3B8', animation: 'spin 1s linear infinite' }} />
              <p style={{ color: '#94A3B8', fontSize: 13, marginTop: 8 }}>Cargando tareas...</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={taskSearch ? 'Sin coincidencias' : 'Sin tareas en esta vista'}
              description={taskSearch ? `No se encontraron tareas para "${taskSearch}".` : 'Publica una tarea para comenzar el ciclo académico con tus estudiantes.'}
              action={<button className="btn btn-primary" onClick={onOpenCreate} style={{ background: '#1E3A8A' }}><Plus size={14} /> Publicar primera tarea</button>}
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              {(() => {
                const groupsMap = {};
                filteredTasks.forEach(t => {
                  const d = t.fecha_limite ? new Date(t.fecha_limite) : null;
                  let dayMonth = 'Sin fecha';
                  let weekday = '';
                  let rawDate = 0;
                  if (d && !isNaN(d.getTime())) {
                    dayMonth = `${d.getDate()} ${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`;
                    weekday = d.toLocaleDateString('es-ES', { weekday: 'long' });
                    rawDate = d.getTime();
                  }
                  const key = `${dayMonth}|||${weekday}`;
                  if (!groupsMap[key]) {
                    groupsMap[key] = { dayMonth, weekday, rawDate, items: [] };
                  }
                  groupsMap[key].items.push(t);
                });

                const sortedGroups = Object.values(groupsMap).sort((a, b) => a.rawDate - b.rawDate);

                return sortedGroups.map((grp, gIdx) => (
                  <div key={gIdx}>
                    {/* Encabezado de fecha estilo Microsoft Teams */}
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
                      <span style={{ fontSize: '14.5px', fontWeight: 700, color: '#0F172A' }}>{grp.dayMonth}</span>
                      {grp.weekday && (
                        <span style={{ fontSize: '12.5px', color: '#64748B' }}>{grp.weekday}</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {grp.items.map(t => {
                        const badge = getTeacherSubjectBadge(t.materia);
                        const dLim = t.fecha_limite ? new Date(t.fecha_limite) : null;
                        const horaStr = dLim && !isNaN(dLim.getTime())
                          ? `${String(dLim.getHours()).padStart(2, '0')}:${String(dLim.getMinutes()).padStart(2, '0')}`
                          : '23:59';

                        return (
                          <div
                            key={t.id}
                            onClick={() => onNavigate('entregas', { filterTaskId: t.id })}
                            style={{
                              background: '#FFFFFF',
                              border: '1px solid #E2E8F0',
                              borderRadius: 8,
                              padding: '13px 18px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 16,
                              cursor: 'pointer',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                              transition: 'all 0.15s ease',
                              flexWrap: 'wrap'
                            }}
                            onMouseEnter={e => {
                              e.currentTarget.style.borderColor = '#BFDBFE';
                              e.currentTarget.style.background = '#F8FAFC';
                            }}
                            onMouseLeave={e => {
                              e.currentTarget.style.borderColor = '#E2E8F0';
                              e.currentTarget.style.background = '#FFFFFF';
                            }}
                          >
                            {/* Izquierda: Ícono cuadrado de materia + Título y detalles */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 320px', minWidth: 0 }}>
                              <div style={{
                                width: 38, height: 38, borderRadius: 8, background: badge.bg,
                                color: '#FFFFFF', fontSize: 11.5, fontWeight: 800,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                              }}>
                                {badge.initials}
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A', marginBottom: 2 }}>
                                  {t.titulo}
                                </div>
                                <div style={{ fontSize: '12px', color: t.esta_vencida ? '#DC2626' : '#64748B', fontWeight: t.esta_vencida ? 600 : 400 }}>
                                  {t.esta_vencida ? 'Venció' : 'Vence'} a las {horaStr} · {t.puntaje_maximo} pts
                                </div>
                                <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: 1 }}>
                                  {[t.materia, t.curso_nombre, t.colegio_nombre].filter(Boolean).join(' · ')}
                                </div>
                              </div>
                            </div>

                            {/* Derecha: Estado de entregas + acción */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '12px' }}>
                                <span style={{ color: '#0F172A', fontWeight: 600 }}>
                                  Entregadas: <strong>{t.entregadas || t.total_entregas || 0}</strong>
                                </span>
                                <span style={{
                                  color: (t.pendientes_calificacion || 0) > 0 ? '#B45309' : '#059669',
                                  background: (t.pendientes_calificacion || 0) > 0 ? '#FEF3C7' : '#ECFDF5',
                                  padding: '2px 8px', borderRadius: 6, fontWeight: 700
                                }}>
                                  Por calificar: {t.pendientes_calificacion || 0}
                                </span>
                              </div>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigate('entregas', { filterTaskId: t.id });
                                }}
                                style={{ height: 30, fontSize: 11.5, background: '#1E3A8A', padding: '0 12px' }}
                              >
                                Ver entregas
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TeacherEvaluacionesIAView({ onNavigate }) {
  const [estructura, setEstructura] = useState([]);
  const [temas, setTemas] = useState([]);
  const [stats, setStats] = useState({ total: 0, completados: 0, en_progreso: 0, pendientes: 0, porcentaje_avance: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingTemas, setLoadingTemas] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [search, setSearch] = useState('');
  const [filterEstado, setFilterEstado] = useState('TODOS');
  const [toggling, setToggling] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [generatingAi, setGeneratingAi] = useState(null);
  const [aiSuccessMsg, setAiSuccessMsg] = useState(null);
  const [aiFeedbackType, setAiFeedbackType] = useState('success');
  const [previewPractica, setPreviewPractica] = useState(null);
  const [uploadDocTema, setUploadDocTema] = useState(null);
  const [uploadDocFile, setUploadDocFile] = useState(null);
  const [uploadDocCantidad, setUploadDocCantidad] = useState(5);
  const [uploadDocDificultad, setUploadDocDificultad] = useState('INTERMEDIO');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const showAiBanner = (msg, type = 'success', durationMs = 7000) => {
    setAiFeedbackType(type);
    setAiSuccessMsg(msg);
    if (durationMs > 0) setTimeout(() => setAiSuccessMsg(null), durationMs);
  };

  const recomputeStats = (all) => {
    const total = all.length;
    const completados = all.filter(t => t.estado === 'COMPLETADO').length;
    const en_progreso = all.filter(t => t.estado === 'EN_PROGRESO').length;
    const pendientes  = all.filter(t => t.estado === 'PENDIENTE').length;
    setStats({ total, completados, en_progreso, pendientes, porcentaje_avance: total > 0 ? Math.round(completados / total * 100) : 0 });
  };

  const [selectedColegioId, setSelectedColegioId] = useState(null);
  const [selectedCursoId, setSelectedCursoId]     = useState(null);
  const [selectedMateriaId, setSelectedMateriaId] = useState(null);

  const loadEstructura = useCallback(async () => {
    setLoading(true);
    try {
      const data = await topicTrackerAPI.materiasConTemas();
      setEstructura(data || []);
      if (data && data.length > 0) {
        const firstColegio = data[0];
        setSelectedColegioId(firstColegio.colegio_id);
        if (firstColegio.cursos && firstColegio.cursos.length > 0) {
          const firstCurso = firstColegio.cursos[0];
          setSelectedCursoId(firstCurso.curso_id);
          if (firstCurso.materias && firstCurso.materias.length > 0) {
            setSelectedMateriaId(firstCurso.materias[0].materia_id);
          }
        }
      }
    } catch (err) {
      console.error('Error loading estructura:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadEstructura(); }, [loadEstructura]);

  const colegios = estructura;
  const cursos = useMemo(() => {
    const c = colegios.find(x => x.colegio_id === selectedColegioId);
    return c ? c.cursos : [];
  }, [colegios, selectedColegioId]);

  const materias = useMemo(() => {
    const c = cursos.find(x => x.curso_id === selectedCursoId);
    return c ? c.materias : [];
  }, [cursos, selectedCursoId]);

  const selectedColegio = colegios.find(x => x.colegio_id === selectedColegioId);
  const selectedCurso   = cursos.find(x => x.curso_id === selectedCursoId);
  const selectedMateria = materias.find(x => x.materia_id === selectedMateriaId);

  useEffect(() => {
    if (!selectedMateriaId) { setTemas([]); return; }
    setLoadingTemas(true);
    topicTrackerAPI.temas(selectedMateriaId)
      .then(res => {
        setTemas(res.temas || []);
        setStats(res.stats || {});
      })
      .catch(console.error)
      .finally(() => setLoadingTemas(false));
  }, [selectedMateriaId]);

  const handleToggleEstado = async (tema) => {
    const nextState = NEXT_STATE[tema.estado];
    setToggling(tema.id);
    try {
      const updated = await topicTrackerAPI.actualizarTema(selectedMateriaId, tema.id, { estado: nextState });
      setTemas(prev => {
        const all = prev.map(t => t.id === tema.id ? {
          ...t, ...updated,
          tiene_practica: updated.tiene_simulador_examen !== undefined ? updated.tiene_simulador_examen : t.tiene_practica,
          practica_id: updated.practica_id || t.practica_id
        } : t);
        recomputeStats(all);
        return all;
      });

      if (updated.tiene_simulador_examen) {
        showAiBanner(`✨ ¡Tema completado! Cuestionario IA activo (${updated.practica_total_preguntas || 5} preguntas) para ${selectedMateria?.total_estudiantes ?? 0} estudiantes.`);
      }
    } catch (err) {
      console.error('Error toggling tema:', err);
    } finally {
      setToggling(null);
    }
  };

  const handleGenerarPractica = async (tema) => {
    setGeneratingAi(tema.id);
    try {
      const res = await aiPracticeAPI.generarPracticaTema(tema.id, { cantidad: 5, dificultad: 'INTERMEDIO' });
      setTemas(prev => prev.map(t => t.id === tema.id ? {
        ...t,
        tiene_practica: true,
        practica_id: res.practica_id,
        practica_total_preguntas: res.total_preguntas,
        tiene_documento: res.documento_extraido ?? t.tiene_documento,
        motor_ia: res.motor_ia,
      } : t));
      const origen = res.documento_chars > 0 ? `analizando el documento (${res.documento_chars} caracteres)` : 'desde la descripción del tema';
      showAiBanner(`✨ Cuestionario IA generado para "${tema.titulo}" (${res.total_preguntas} preguntas, ${origen}). Notificados: ${res.notificados ?? 0} estudiantes.`);
    } catch (err) {
      showAiBanner('Error generando simulador con IA: ' + (err.message || 'Error del servidor'), 'error', 8000);
    } finally {
      setGeneratingAi(null);
    }
  };

  const handleVerPractica = async (tema) => {
    if (!tema.practica_id) return;
    setPreviewPractica({ loading: true, tema, data: null, error: '' });
    try {
      const data = await aiPracticeAPI.getPracticaDetail(tema.practica_id);
      setPreviewPractica({ loading: false, tema, data, error: '' });
    } catch (err) {
      setPreviewPractica({ loading: false, tema, data: null, error: err.message || 'No se pudo cargar la vista previa del cuestionario.' });
    }
  };

  const handleUploadDocSubmit = async (e) => {
    e.preventDefault();
    if (!uploadDocTema || !uploadDocFile) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('archivo', uploadDocFile);
      fd.append('cantidad', String(uploadDocCantidad));
      fd.append('dificultad', uploadDocDificultad);
      const res = await aiPracticeAPI.generarPracticaTema(uploadDocTema.id, fd);
      setTemas(prev => prev.map(t => t.id === uploadDocTema.id ? {
        ...t,
        tiene_practica: true,
        practica_id: res.practica_id,
        practica_total_preguntas: res.total_preguntas,
        tiene_documento: res.documento_extraido ?? t.tiene_documento,
        motor_ia: res.motor_ia,
      } : t));
      if (res.archivo_sin_texto) {
        showAiBanner(`⚠ Se subió "${uploadDocFile.name}" pero no se pudo extraer texto legible (usa .docx, PDF con texto o .txt). Se generó con el título/descripción (${res.total_preguntas} preguntas).`, 'warning', 9000);
      } else {
        showAiBanner(`✨ Documento leído (${res.documento_chars} caracteres) y cuestionario de "${uploadDocTema.titulo}" actualizado con ${res.total_preguntas} preguntas para ${res.notificados ?? 0} estudiantes.`);
      }
      setUploadDocTema(null);
      setUploadDocFile(null);
    } catch (err) {
      showAiBanner('Error procesando el documento: ' + (err.message || 'Error del servidor'), 'error', 8000);
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDelete = async (tema) => {
    if (!window.confirm(`¿Eliminar el tema "${tema.titulo}"? Esta acción no se puede deshacer.`)) return;
    setDeleting(tema.id);
    try {
      await topicTrackerAPI.eliminarTema(selectedMateriaId, tema.id);
      setTemas(prev => {
        const all = prev.filter(t => t.id !== tema.id);
        recomputeStats(all);
        return all;
      });
    } catch (err) { console.error(err); }
    finally { setDeleting(null); }
  };

  const handleTemaCreated = (newTema) => {
    setTemas(prev => {
      const exists = prev.some(t => t.id === newTema.id);
      const all = exists ? prev.map(t => (t.id === newTema.id ? { ...t, ...newTema } : t)) : [...prev, newTema];
      recomputeStats(all);
      return all;
    });
    const totalEst = newTema?.total_estudiantes ?? selectedMateria?.total_estudiantes ?? 0;
    if (newTema?.archivo_sin_texto) {
      showAiBanner(`⚠ Tema "${newTema.titulo}" guardado, pero el archivo no contiene texto extraíble (convierte .doc o PDF escaneado a .docx/.txt para preguntas basadas en el texto).`, 'warning', 9000);
    } else if (newTema?.tiene_practica) {
      const docInfo = newTema.tiene_documento ? 'basado en el documento subido' : 'desde la descripción del tema';
      const pregInfo = newTema.practica_total_preguntas ? `${newTema.practica_total_preguntas} preguntas` : 'cuestionario IA';
      if (totalEst === 0) {
        showAiBanner(`✓ Cuestionario IA generado (${pregInfo}, ${docInfo}), pero esta materia tiene 0 estudiantes inscritos aún.`, 'warning', 9000);
      } else {
        showAiBanner(`✨ ¡Contenido "${newTema.titulo}" publicado (${pregInfo}, ${docInfo}) y visible para tus ${totalEst} estudiantes!`);
      }
    }
  };

  const filteredTemas = temas.filter(t => {
    if (filterEstado !== 'TODOS' && t.estado !== filterEstado) return false;
    if (search && !t.titulo.toLowerCase().includes(search.toLowerCase()) &&
        !(t.descripcion || '').toLowerCase().includes(search.toLowerCase()) &&
        !(t.unidad || '').toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (loading) return <Loading text="Cargando evaluaciones y avance curricular con IA..." />;

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', background: '#F8FAFC', flexWrap: 'wrap' }}>
      <TeamsHierarchyLeftRail
        colegios={estructura}
        selectedMateriaId={selectedMateriaId}
        allowAll={false}
        selectCombo={(colId, curId, matId) => {
          setSelectedColegioId(colId);
          setSelectedCursoId(curId);
          setSelectedMateriaId(matId);
        }}
      />
      <div className="page-container" style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/*  HEADER  */}
          <div style={{
            background: '#FFFFFF', borderRadius: 12, border: '1px solid #E2E8F0',
            padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12,
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={19} style={{ color: '#4338CA' }} /> Generador Automático de Evaluaciones con IA
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: 0 }}>
                Sube el contenido de un tema y la IA creará y publicará automáticamente el cuestionario en el perfil de tus estudiantes.
              </p>
              {selectedMateriaId && (
                <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, color: '#1E3A8A', background: '#EFF6FF', padding: '2px 8px', borderRadius: 6 }}>{selectedColegio?.colegio_nombre}</span>
                  <span style={{ color: '#94A3B8' }}>›</span>
                  <span style={{ fontWeight: 700, color: '#0369A1', background: '#E0F2FE', padding: '2px 8px', borderRadius: 6 }}>{selectedCurso?.curso_nombre}</span>
                  <span style={{ color: '#94A3B8' }}>›</span>
                  <span style={{ fontWeight: 700, color: '#3730A3', background: '#EEF2FF', padding: '2px 8px', borderRadius: 6 }}>{selectedMateria?.materia_nombre}</span>
                  <span style={{
                    fontWeight: 700,
                    color: (selectedMateria?.total_estudiantes ?? 0) > 0 ? '#065F46' : '#B45309',
                    background: (selectedMateria?.total_estudiantes ?? 0) > 0 ? '#ECFDF5' : '#FEF3C7',
                    padding: '2px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4
                  }}>
                    <Users size={11} /> {selectedMateria?.total_estudiantes ?? 0} estudiantes
                  </span>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={loadEstructura}
                style={{ height: 36, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <RefreshCw size={13} /> Actualizar
              </button>
              {selectedMateriaId && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowAddModal(true)}
                  style={{ height: 36, display: 'inline-flex', alignItems: 'center', gap: 6, background: '#4338CA', fontWeight: 700 }}
                >
                  <Plus size={15} /> Subir Tema y Generar IA
                </button>
              )}
            </div>
          </div>

      {/* Warning when selected materia has 0 students */}
      {selectedMateriaId && (selectedMateria?.total_estudiantes ?? 0) === 0 && (
        <div style={{
          background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10,
          padding: '10px 14px', fontSize: 12.5, color: '#92400E',
          display: 'flex', alignItems: 'center', gap: 8
        }}>
          <AlertTriangle size={16} color="#D97706" style={{ flexShrink: 0 }} />
          <span>
            La materia <strong>{selectedMateria?.materia_nombre}</strong> ({selectedCurso?.curso_nombre}) tiene <strong>0 estudiantes inscritos</strong> actualmente. Los cuestionarios que generes aquí se mostrarán en cuanto haya estudiantes inscritos en este curso.
          </span>
        </div>
      )}

      {/*  STATS CARDS + PROGRESS BAR  */}
      {selectedMateriaId && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Progress bar */}
          <div style={{
            background: '#FFFFFF', borderRadius: 12, border: '1px solid #E2E8F0',
            padding: '14px 20px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 13, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={16} style={{ color: '#4338CA' }} /> Progreso curricular de la materia
              </span>
              <span style={{
                fontSize: 18, fontWeight: 900,
                color: stats.porcentaje_avance >= 80 ? '#059669' : stats.porcentaje_avance >= 40 ? '#D97706' : '#DC2626'
              }}>
                {stats.porcentaje_avance}%
              </span>
            </div>
            <div style={{ background: '#F1F5F9', borderRadius: 999, height: 10, overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 999, transition: 'width 0.5s ease',
                width: `${stats.porcentaje_avance}%`,
                background: stats.porcentaje_avance >= 80 ? 'linear-gradient(90deg,#059669,#34D399)'
                          : stats.porcentaje_avance >= 40 ? 'linear-gradient(90deg,#D97706,#FBBF24)'
                          : 'linear-gradient(90deg,#DC2626,#F87171)'
              }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: '#94A3B8' }}>
              <span>{stats.completados} temas completados</span>
              <span>{stats.total} temas en total</span>
            </div>
          </div>

          {/* Stat mini-cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {[
              { label: 'Total Temas', value: stats.total, color: '#4338CA', bg: '#EEF2FF', icon: '' },
              { label: 'Completados', value: stats.completados, color: '#059669', bg: '#D1FAE5', icon: '\u2705' },
              { label: 'En Progreso', value: stats.en_progreso, color: '#D97706', bg: '#FEF3C7', icon: '' },
              { label: 'Pendientes',  value: stats.pendientes,  color: '#64748B', bg: '#F1F5F9', icon: '' },
            ].map(s => (
              <div key={s.label} style={{
                background: s.bg, borderRadius: 10, padding: '12px 14px',
                border: `1.5px solid ${s.color}22`, textAlign: 'center'
              }}>
                <div style={{ fontSize: 20 }}>{s.icon}</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: s.color, lineHeight: 1.1 }}>{s.value}</div>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600, marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/*  TOPIC LIST  */}
      {selectedMateriaId && (
        <div style={{
          background: '#FFFFFF', borderRadius: 12, border: '1px solid #E2E8F0',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)', overflow: 'hidden'
        }}>
          {/* AI Feedback Alert */}
          {aiSuccessMsg && (
            <div style={{
              background: aiFeedbackType === 'error' ? '#FEF2F2' : aiFeedbackType === 'warning' ? '#FFFBEB' : '#F0FDF4',
              borderBottom: `1.5px solid ${aiFeedbackType === 'error' ? '#FECACA' : aiFeedbackType === 'warning' ? '#FDE68A' : '#BBF7D0'}`,
              color: aiFeedbackType === 'error' ? '#991B1B' : aiFeedbackType === 'warning' ? '#92400E' : '#166534',
              padding: '10px 16px', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {aiFeedbackType === 'error'
                  ? <AlertTriangle size={16} color="#DC2626" />
                  : aiFeedbackType === 'warning'
                    ? <AlertTriangle size={16} color="#D97706" />
                    : <Sparkles size={16} color="#16A34A" />}
                {aiSuccessMsg}
              </span>
              <button onClick={() => setAiSuccessMsg(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>
                <X size={14} />
              </button>
            </div>
          )}

          {/* Toolbar */}
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid #F1F5F9',
            display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'
          }}>
            {/* Search */}
            <div style={{ position: 'relative', flex: '1 1 200px' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                className="form-control"
                style={{ paddingLeft: 30, height: 34, fontSize: '12.5px' }}
                placeholder="Buscar tema, unidad..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            {/* Estado filter tabs */}
            <div style={{ display: 'flex', gap: 6 }}>
              {['TODOS', 'PENDIENTE', 'EN_PROGRESO', 'COMPLETADO'].map(est => {
                const cfg = est === 'TODOS' ? { label: 'Todos', color: '#4338CA', bg: '#EEF2FF' } : ESTADO_CONFIG[est];
                const isActive = filterEstado === est;
                return (
                  <button
                    key={est}
                    onClick={() => setFilterEstado(est)}
                    style={{
                      padding: '5px 12px', borderRadius: 8, fontSize: 12, fontWeight: isActive ? 700 : 500,
                      border: isActive ? `1.5px solid ${cfg.color}` : '1px solid #E2E8F0',
                      background: isActive ? cfg.bg : '#F8FAFC', color: isActive ? cfg.color : '#64748B',
                      cursor: 'pointer'
                    }}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topic rows */}
          {loadingTemas ? (
            <div style={{ padding: 40, textAlign: 'center' }}>
              <RefreshCw size={24} style={{ color: '#94A3B8', animation: 'spin 1s linear infinite' }} />
              <p style={{ color: '#94A3B8', fontSize: 13, marginTop: 8 }}>Cargando temas...</p>
            </div>
          ) : filteredTemas.length === 0 ? (
            <div style={{ padding: '48px 20px', textAlign: 'center' }}>
              <BookOpen size={40} style={{ color: '#CBD5E1', marginBottom: 12 }} />
              <p style={{ fontSize: 15, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
                {temas.length === 0 ? 'Aún no hay temas registrados' : 'Sin temas que coincidan con el filtro'}
              </p>
              <p style={{ fontSize: 12.5, color: '#94A3B8', marginBottom: 16 }}>
                {temas.length === 0
                  ? 'Agrega los temas del programa para hacer seguimiento de tu avance curricular.'
                  : 'Prueba cambiando el filtro de estado o la Búsqueda.'}
              </p>
              {temas.length === 0 && (
                <button className="btn btn-primary" onClick={() => setShowAddModal(true)} style={{ background: '#4338CA' }}>
                  <Plus size={14} /> Agregar primer tema
                </button>
              )}
            </div>
          ) : (
            <div>
              {filteredTemas.map((tema, idx) => {
                const cfg = ESTADO_CONFIG[tema.estado] || ESTADO_CONFIG.PENDIENTE;
                const isToggling = toggling === tema.id;
                const isDeleting = deleting === tema.id;
                return (
                  <div
                    key={tema.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '14px 16px',
                      borderBottom: idx < filteredTemas.length - 1 ? '1px solid #F1F5F9' : 'none',
                      transition: 'background 0.15s',
                      background: tema.estado === 'COMPLETADO' ? '#FAFFFE' : '#FFFFFF',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#F8FAFC'}
                    onMouseLeave={e => e.currentTarget.style.background = tema.estado === 'COMPLETADO' ? '#FAFFFE' : '#FFFFFF'}
                  >
                    {/* Status icon */}
                    <button
                      onClick={() => handleToggleEstado(tema)}
                      disabled={isToggling}
                      title={`Cambiar estado (${ESTADO_CONFIG[NEXT_STATE[tema.estado]].label})`}
                      style={{
                        flexShrink: 0, width: 34, height: 34,
                        border: `1.5px solid ${cfg.color}55`,
                        background: cfg.bg, color: cfg.color,
                        borderRadius: 8, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all 0.15s', opacity: isToggling ? 0.5 : 1
                      }}
                    >
                      {isToggling ? '...' : (tema.estado === 'COMPLETADO' ? <CheckCircle size={17} /> : <Clock size={17} />)}
                    </button>

                    {/* Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          fontWeight: 700, fontSize: '14px', color: '#0F172A'
                        }}>
                          {tema.orden > 0 && <span style={{ color: '#94A3B8', fontSize: 12, marginRight: 4 }}>#{tema.orden}</span>}
                          {tema.titulo}
                        </span>
                        {tema.unidad && (
                          <span style={{
                            fontSize: 11, background: '#EEF2FF', color: '#4338CA',
                            padding: '1px 7px', borderRadius: 6, fontWeight: 600
                          }}>{tema.unidad}</span>
                        )}
                        <span style={{
                          fontSize: 11, background: cfg.bg, color: cfg.color,
                          padding: '1px 7px', borderRadius: 6, fontWeight: 700, border: `1px solid ${cfg.color}44`
                        }}>{cfg.label}</span>
                        {tema.tiene_documento && (
                          <span style={{
                            fontSize: 10.5, background: '#EFF6FF', color: '#1D4ED8',
                            padding: '1px 7px', borderRadius: 6, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3
                          }}>
                            <FileText size={10} /> Doc analizado
                          </span>
                        )}
                      </div>
                      {tema.descripcion && (
                        <p style={{ fontSize: '12px', color: '#64748B', margin: '3px 0 0', lineHeight: 1.4 }}>
                          {tema.descripcion}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {/* AI Exam Practice Action */}
                      {tema.tiene_practica ? (
                        <>
                          <button
                            onClick={() => handleVerPractica(tema)}
                            title="Previsualizar el cuestionario generado tal como lo verán los estudiantes"
                            style={{
                              padding: '5px 9px', borderRadius: 6, fontSize: 11.5, fontWeight: 700,
                              background: '#EEF2FF', color: '#3730A3', border: '1px solid #C7D2FE',
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <Eye size={12} /> Ver ({tema.practica_total_preguntas || 5})
                          </button>
                          <button
                            onClick={() => handleGenerarPractica(tema)}
                            disabled={generatingAi === tema.id}
                            title="Evaluación IA publicada en el perfil del estudiante. Clic para regenerar preguntas."
                            style={{
                              padding: '5px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 700,
                              background: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0',
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <Sparkles size={12} color="#059669" />
                            {generatingAi === tema.id ? 'Regenerando...' : '✓ Publicada'}
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => handleGenerarPractica(tema)}
                          disabled={generatingAi === tema.id}
                          title="Genera un simulador de examen con ejercicios didácticos para que practiquen tus alumnos."
                          style={{
                            padding: '4px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                            background: 'linear-gradient(135deg, #4F46E5, #6366F1)', color: '#FFFFFF',
                            border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                            whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(79, 70, 229, 0.25)'
                          }}
                        >
                          <Sparkles size={11} />
                          {generatingAi === tema.id ? 'Generando...' : 'Generar Simulador IA'}
                        </button>
                      )}

                      <button
                        onClick={() => { setUploadDocTema(tema); setUploadDocFile(null); }}
                        title="Subir o reemplazar documento Word (.docx), PDF o TXT y regenerar preguntas IA"
                        style={{
                          padding: '5px 9px', borderRadius: 6, fontSize: 11.5, fontWeight: 600,
                          border: '1px solid #CBD5E1', background: '#FFFFFF', color: '#334155',
                          cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <Upload size={11} /> Doc
                      </button>

                      <button
                        onClick={() => handleToggleEstado(tema)}
                        disabled={isToggling}
                        style={{
                          padding: '5px 10px', borderRadius: 6, fontSize: 11.5, fontWeight: 700,
                          border: `1.5px solid ${cfg.color}`, background: cfg.bg, color: cfg.color,
                          cursor: 'pointer', whiteSpace: 'nowrap'
                        }}
                      >
                        {cfg.btn}
                      </button>
                      <button
                        onClick={() => handleDelete(tema)}
                        disabled={isDeleting}
                        style={{
                          padding: '5px 8px', borderRadius: 6, fontSize: 11.5,
                          border: '1px solid #FEE2E2', background: '#FFF5F5', color: '#DC2626',
                          cursor: 'pointer'
                        }}
                        title="Eliminar tema"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/*  NO MATERIA SELECTED  */}
      {!selectedMateriaId && !loading && (
        <div style={{
          background: '#FFFFFF', borderRadius: 12, border: '1px dashed #CBD5E1',
          padding: '48px 20px', textAlign: 'center'
        }}>
          <BookOpen size={44} style={{ color: '#CBD5E1', marginBottom: 12 }} />
          <p style={{ fontSize: 15, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Selecciona un Colegio, Curso y Materia</p>
          <p style={{ fontSize: 12.5, color: '#94A3B8' }}>Usa los selectores de arriba para ver y gestionar los temas curriculares.</p>
        </div>
      )}

      {/*  ADD TEMA MODAL  */}
      {showAddModal && selectedMateriaId && (
        <AddTemaModal
          materiaId={selectedMateriaId}
          onClose={() => setShowAddModal(false)}
          onCreated={handleTemaCreated}
        />
      )}

      {/*  UPLOAD DOC TO EXISTING TEMA MODAL  */}
      {uploadDocTema && (
        <Modal open={true} onClose={() => setUploadDocTema(null)} title={`Subir Documento para "${uploadDocTema.titulo}"`}>
          <form onSubmit={handleUploadDocSubmit}>
            <div style={{
              background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: 8,
              padding: '10px 12px', marginBottom: 14, fontSize: 12, color: '#3730A3'
            }}>
              Sube un archivo <strong>.docx</strong>, <strong>.pdf</strong> o <strong>.txt</strong>. La IA extraerá el texto del documento y regenerará preguntas basadas directamente en él.
            </div>
            <div className="form-group">
              <label className="form-label">Archivo del Tema <span className="required">*</span></label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                className="form-control"
                required
                onChange={e => setUploadDocFile(e.target.files?.[0] || null)}
                style={{ padding: '6px 10px', fontSize: 12 }}
              />
              {uploadDocFile && (
                <div style={{ fontSize: 11, color: uploadDocFile.size > 15 * 1024 * 1024 ? '#DC2626' : '#059669', marginTop: 4, fontWeight: 600 }}>
                  {uploadDocFile.size > 15 * 1024 * 1024
                    ? `✕ Archivo demasiado grande (${(uploadDocFile.size / (1024 * 1024)).toFixed(1)} MB). Máximo 15 MB.`
                    : `✓ Seleccionado: ${uploadDocFile.name} (${uploadDocFile.size >= 1024 * 1024 ? `${(uploadDocFile.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(uploadDocFile.size / 1024))} KB`})`}
                </div>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Cantidad de Preguntas</label>
                <select className="form-control" value={uploadDocCantidad} onChange={e => setUploadDocCantidad(Number(e.target.value))}>
                  <option value={5}>5 preguntas</option>
                  <option value={8}>8 preguntas</option>
                  <option value={10}>10 preguntas</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Dificultad</label>
                <select className="form-control" value={uploadDocDificultad} onChange={e => setUploadDocDificultad(e.target.value)}>
                  <option value="BASICO">Básico</option>
                  <option value="INTERMEDIO">Intermedio</option>
                  <option value="AVANZADO">Avanzado</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setUploadDocTema(null)}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={uploadingDoc || !uploadDocFile || uploadDocFile.size > 15 * 1024 * 1024} style={{ background: '#4338CA' }}>
                <Sparkles size={14} /> {uploadingDoc ? 'Procesando documento...' : 'Generar Cuestionario desde Doc'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/*  TEACHER PREVIEW QUIZ MODAL  */}
      {previewPractica && (
        <Modal
          open={true}
          onClose={() => setPreviewPractica(null)}
          title={previewPractica.data?.titulo || `Vista Previa: ${previewPractica.tema?.titulo}`}
        >
          {previewPractica.loading ? (
            <Loading text="Cargando cuestionario generado..." />
          ) : previewPractica.error ? (
            <Alert type="error">{previewPractica.error}</Alert>
          ) : previewPractica.data ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '65vh', overflowY: 'auto', paddingRight: 4 }}>
              <div style={{
                display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 12px',
                background: '#F8FAFC', borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12
              }}>
                <span style={{ fontWeight: 700, color: '#3730A3' }}>{previewPractica.data.total_preguntas} preguntas</span>
                <span>·</span>
                <span>Dificultad: <strong>{previewPractica.data.dificultad}</strong></span>
                <span>·</span>
                <span>Motor: <strong>{previewPractica.data.motor_ia}</strong></span>
              </div>
              {(previewPractica.data.preguntas || []).map((q, idx) => (
                <div key={q.id || idx} style={{ border: '1px solid #E2E8F0', borderRadius: 8, padding: 12, background: '#FFFFFF' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A', marginBottom: 8 }}>
                    {idx + 1}. {q.pregunta}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                    {(q.opciones || []).map((op, oi) => {
                      const isCorrect = op === q.respuesta_correcta;
                      return (
                        <div key={oi} style={{
                          fontSize: 12, padding: '5px 8px', borderRadius: 6,
                          background: isCorrect ? '#ECFDF5' : '#F8FAFC',
                          border: `1px solid ${isCorrect ? '#6EE7B7' : '#E2E8F0'}`,
                          color: isCorrect ? '#065F46' : '#334155',
                          fontWeight: isCorrect ? 700 : 400
                        }}>
                          {isCorrect ? '✓ ' : '• '} {op}
                        </div>
                      );
                    })}
                  </div>
                  {q.explicacion && (
                    <div style={{ fontSize: 11.5, color: '#475569', background: '#EFF6FF', padding: '6px 8px', borderRadius: 6 }}>
                      <strong>Explicación:</strong> {q.explicacion}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </Modal>
      )}
      </div>
    </div>
  );
}

export function CreateTaskForm({ onSuccess, onCancel }) {
  const [courses, setCourses] = useState([]);
  const [selectedColegio, setSelectedColegio] = useState('');
  const [selectedCurso, setSelectedCurso] = useState('');
  const [form, setForm] = useState({
    curso_id: '',
    espacio_id: '',
    titulo: '',
    descripcion: '',
    materia: '',
    fecha_limite: '',
    trimestre: getCurrentTrimestre(),
    puntaje_maximo: 100,
    indicaciones: '',
    prioridad: 'MEDIA',
    material_nombre: '',
    material_url: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showRubrica, setShowRubrica] = useState(false);
  const [rubricaData, setRubricaData] = useState(null);

  useEffect(() => {
    commonAPI.courses().then(data => {
      const list = data || [];
      setCourses(list);
      const cols = Array.from(new Set(list.map(c => c.colegio_nombre).filter(Boolean)));
      if (cols.length === 1) {
        setSelectedColegio(cols[0]);
      }
    }).catch(console.error);
  }, []);

  const colegiosList = useMemo(() => {
    return Array.from(new Set(courses.map(c => c.colegio_nombre).filter(Boolean)));
  }, [courses]);

  const cursosList = useMemo(() => {
    const filtered = selectedColegio ? courses.filter(c => c.colegio_nombre === selectedColegio) : courses;
    return Array.from(new Set(filtered.map(c => c.curso_nombre).filter(Boolean)));
  }, [courses, selectedColegio]);

  const espaciosDisponibles = useMemo(() => {
    return courses.filter(c => {
      if (selectedColegio && c.colegio_nombre && c.colegio_nombre !== selectedColegio) return false;
      if (selectedCurso && c.curso_nombre && c.curso_nombre !== selectedCurso) return false;
      return true;
    });
  }, [courses, selectedColegio, selectedCurso]);

  const setF = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.titulo || !form.fecha_limite || !form.curso_id) {
      setError('Completa los campos obligatorios: Colegio/Curso/Materia, Título y Fecha límite.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await teacherAPI.createTask({
        ...form,
        espacio_id: form.curso_id,
        rubrica: rubricaData
      });
      onSuccess?.(res);
    } catch (err) {
      setError(err.message || 'Error al crear la tarea.');
    } finally {
      setLoading(false);
    }
  };

  if (showRubrica) {
    return (
      <RubricaEditor 
        rubrica={rubricaData}
        onSave={(data) => {
          setRubricaData(data);
          setShowRubrica(false);
        }}
        onCancel={() => setShowRubrica(false)}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div className="form-group" style={{ gridColumn: '1/-1' }}>
          <label className="form-label">Título de la tarea <span className="required">*</span></label>
          <input
            className="form-control"
            placeholder="Ej: Informe de Laboratorio N° 2 - Dinamica y Leyes de Newton"
            value={form.titulo}
            onChange={e => setF('titulo', e.target.value)}
            required
          />
        </div>

        {/* Jerarquía: Colegio -> Curso -> Materia / Espacio */}
        <div className="form-group">
          <label className="form-label">Colegio</label>
          <select
            className="form-control"
            value={selectedColegio}
            onChange={e => {
              setSelectedColegio(e.target.value);
              setSelectedCurso('');
              setF('curso_id', '');
              setF('espacio_id', '');
            }}
          >
            <option value="">Todos los colegios...</option>
            {colegiosList.map(col => (
              <option key={col} value={col}>{col}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Curso / Grado</label>
          <select
            className="form-control"
            value={selectedCurso}
            onChange={e => {
              setSelectedCurso(e.target.value);
              setF('curso_id', '');
              setF('espacio_id', '');
            }}
          >
            <option value="">Todos los cursos...</option>
            {cursosList.map(cur => (
              <option key={cur} value={cur}>{cur}</option>
            ))}
          </select>
        </div>

        <div className="form-group" style={{ gridColumn: '1/-1' }}>
          <label className="form-label">Materia / Espacio Académico <span className="required">*</span></label>
          <select
            className="form-control"
            value={form.curso_id}
            onChange={e => {
              const val = e.target.value;
              const c = courses.find(x => x.id === parseInt(val));
              setF('curso_id', val);
              setF('espacio_id', val);
              if (c) {
                setF('materia', c.materia_nombre || c.nombre);
                if (c.colegio_nombre && !selectedColegio) setSelectedColegio(c.colegio_nombre);
                if (c.curso_nombre && !selectedCurso) setSelectedCurso(c.curso_nombre);
              }
            }}
            required
          >
            <option value="">Selecciona la materia o espacio donde publicar la tarea...</option>
            {espaciosDisponibles.map(c => (
              <option key={c.id} value={c.id}>
                {c.nombre} {c.curso_nombre ? `— ${c.curso_nombre}` : ''} {c.colegio_nombre ? `(${c.colegio_nombre})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Fecha y hora limite <span className="required">*</span></label>
          <input
            className="form-control"
            type="datetime-local"
            value={form.fecha_limite}
            onChange={e => setF('fecha_limite', e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label">Puntaje maximo (0 - 100)</label>
          <input
            className="form-control"
            type="number"
            min="1"
            max="100"
            value={form.puntaje_maximo}
            onChange={e => setF('puntaje_maximo', parseInt(e.target.value) || 100)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Trimestre Académico <span className="required">*</span></label>
          <select className="form-control" value={form.trimestre} onChange={e => setF('trimestre', e.target.value)}>
            <option value="1">1er Trimestre</option>
            <option value="2">2do Trimestre</option>
            <option value="3">3er Trimestre</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Nivel de Prioridad</label>
          <select className="form-control" value={form.prioridad} onChange={e => setF('prioridad', e.target.value)}>
            <option value="ALTA">Alta</option>
            <option value="MEDIA">Media</option>
            <option value="BAJA">Baja</option>
          </select>
        </div>

        <div className="form-group" style={{ gridColumn: '1/-1' }}>
          <label className="form-label">Descripción general de la tarea</label>
          <textarea
            className="form-control"
            rows={3}
            placeholder="Detalla en qué consiste la actividad a realizar..."
            value={form.descripcion}
            onChange={e => setF('descripcion', e.target.value)}
          />
        </div>

        <div className="form-group" style={{ gridColumn: '1/-1' }}>
          <label className="form-label">Indicaciones especificas para el estudiante</label>
          <textarea
            className="form-control"
            rows={2}
            placeholder="Formato requerido, normas de presentacion, criterios de evaluacion..."
            value={form.indicaciones}
            onChange={e => setF('indicaciones', e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Nombre del material adjunto (opcional)</label>
          <input
            className="form-control"
            placeholder="Guia_Practica_02.pdf"
            value={form.material_nombre}
            onChange={e => setF('material_nombre', e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">URL del material adjunto (opcional)</label>
          <input
            className="form-control"
            placeholder="https://edusmart.edu/recursos/guia.pdf"
            value={form.material_url}
            onChange={e => setF('material_url', e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
        <div>
          <button type="button" className="btn btn-secondary" onClick={() => setShowRubrica(true)}>
            <Plus size={14} /> Anadir Rubrica
          </button>
          {rubricaData && <span style={{ marginLeft: 10, fontSize: '12px', color: '#107C41' }}><CheckCircle size={14} style={{ verticalAlign: 'middle' }} /> Rubrica configurada</span>}
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Plus size={14} /> {loading ? 'Publicando...' : 'Publicar tarea'}
          </button>
        </div>
      </div>
    </form>
  );
}

// ============================================================
// 3. TEACHER SUBMISSIONS VIEW (REVISION Y CALIFICACION DE ENTREGAS)
// ============================================================
export function TeacherSubmissionsView({ initialTaskId }) {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('todas'); // 'todas' | 'pendientes' | 'calificadas' | 'atrasadas'
  const [search, setSearch] = useState('');
  const [gradingEntrega, setGradingEntrega] = useState(null);
  const [viewsModalTask, setViewsModalTask] = useState(null);
  const [devolverEntrega, setDevolverEntrega] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  // Jerarquia academica
  const [estructura, setEstructura] = useState([]);
  const [selectedColegioId, setSelectedColegioId] = useState('TODOS');
  const [selectedCursoId, setSelectedCursoId] = useState('TODOS');
  const [selectedMateriaId, setSelectedMateriaId] = useState('TODOS');
  const [selectedTareaId, setSelectedTareaId] = useState(initialTaskId || 'TODAS');

  const loadSubmissions = useCallback(() => {
    setLoading(true);
    teacherAPI.allSubmissions()
      .then(res => setSubmissions(res || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const loadEstructura = useCallback(async () => {
    try {
      const data = await topicTrackerAPI.materiasConTemas();
      setEstructura(data || []);
    } catch (err) {
      console.error('Error cargando estructura:', err);
    }
  }, []);

  useEffect(() => {
    loadSubmissions();
    loadEstructura();
  }, [loadSubmissions, loadEstructura]);

  // Derivados de la estructura
  const colegios = estructura;

  const cursosDisponibles = useMemo(() => {
    if (selectedColegioId === 'TODOS') {
      return colegios.flatMap(c => c.cursos || []);
    }
    const c = colegios.find(x => x.colegio_id === selectedColegioId);
    return c ? c.cursos : [];
  }, [colegios, selectedColegioId]);

  const materiasDisponibles = useMemo(() => {
    if (selectedCursoId === 'TODOS') {
      return cursosDisponibles.flatMap(cr => cr.materias || []);
    }
    const cr = cursosDisponibles.find(x => x.curso_id === selectedCursoId);
    return cr ? cr.materias : [];
  }, [cursosDisponibles, selectedCursoId]);

  const selectedColegio = colegios.find(x => x.colegio_id === selectedColegioId);
  const selectedCurso   = cursosDisponibles.find(x => x.curso_id === selectedCursoId);
  const selectedMateria = materiasDisponibles.find(x => x.materia_id === selectedMateriaId);

  // Tareas unicas disponibles segun el filtro
  const tareasDisponibles = useMemo(() => {
    const map = new Map();
    submissions.forEach(s => {
      if (selectedColegioId !== 'TODOS' && s.colegio_id !== selectedColegioId) return;
      if (selectedCursoId !== 'TODOS' && s.curso_id !== selectedCursoId) return;
      if (selectedMateriaId !== 'TODOS' && s.materia_id !== selectedMateriaId) return;
      if (!map.has(s.tarea_id)) {
        map.set(s.tarea_id, { id: s.tarea_id, titulo: s.tarea_titulo });
      }
    });
    return Array.from(map.values());
  }, [submissions, selectedColegioId, selectedCursoId, selectedMateriaId]);

  // Manejadores de cascada
  const onSelectColegio = (val) => {
    const id = val === 'TODOS' ? 'TODOS' : parseInt(val);
    setSelectedColegioId(id);
    setSelectedCursoId('TODOS');
    setSelectedMateriaId('TODOS');
    setSelectedTareaId('TODAS');
  };

  const onSelectCurso = (val) => {
    const id = val === 'TODOS' ? 'TODOS' : parseInt(val);
    setSelectedCursoId(id);
    setSelectedMateriaId('TODOS');
    setSelectedTareaId('TODAS');
  };

  const onSelectMateria = (val) => {
    const id = val === 'TODOS' ? 'TODOS' : parseInt(val);
    setSelectedMateriaId(id);
    setSelectedTareaId('TODAS');
  };

  const resetFilters = () => {
    setSelectedColegioId('TODOS');
    setSelectedCursoId('TODOS');
    setSelectedMateriaId('TODOS');
    setSelectedTareaId('TODAS');
    setFilter('todas');
    setSearch('');
  };

  const isSubGraded = (s) => !!s.calificacion || (s.nota !== null && s.nota !== undefined) || s.estado === 'CALIFICADO';

  // Filtrado final
  const filtered = useMemo(() => {
    return submissions.filter(s => {
      if (selectedColegioId !== 'TODOS' && s.colegio_id !== selectedColegioId) return false;
      if (selectedCursoId !== 'TODOS' && s.curso_id !== selectedCursoId) return false;
      if (selectedMateriaId !== 'TODOS' && s.materia_id !== selectedMateriaId) return false;
      if (selectedTareaId !== 'TODAS' && s.tarea_id !== parseInt(selectedTareaId)) return false;

      // Filtro de busqueda
      if (search) {
        const q = search.toLowerCase();
        const matches = (s.estudiante_nombre || '').toLowerCase().includes(q) ||
          (s.tarea_titulo || '').toLowerCase().includes(q) ||
          (s.estudiante_matricula || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      // Filtro de estado
      if (filter === 'pendientes') return !isSubGraded(s) && s.estado !== 'DEVUELTA';
      if (filter === 'calificadas') return isSubGraded(s);
      if (filter === 'atrasadas') return s.es_tardia || s.estado === 'ATRASADO';

      return true;
    });
  }, [submissions, selectedColegioId, selectedCursoId, selectedMateriaId, selectedTareaId, search, filter]);

  // Metricas para la seleccion actual
  const stats = useMemo(() => {
    const base = submissions.filter(s => {
      if (selectedColegioId !== 'TODOS' && s.colegio_id !== selectedColegioId) return false;
      if (selectedCursoId !== 'TODOS' && s.curso_id !== selectedCursoId) return false;
      if (selectedMateriaId !== 'TODOS' && s.materia_id !== selectedMateriaId) return false;
      if (selectedTareaId !== 'TODAS' && s.tarea_id !== parseInt(selectedTareaId)) return false;
      return true;
    });

    return {
      total: base.length,
      pendientes: base.filter(s => !isSubGraded(s) && s.estado !== 'DEVUELTA').length,
      calificadas: base.filter(s => isSubGraded(s)).length,
      atrasadas: base.filter(s => s.es_tardia || s.estado === 'ATRASADO').length,
    };
  }, [submissions, selectedColegioId, selectedCursoId, selectedMateriaId, selectedTareaId]);

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', background: '#F8FAFC', flexWrap: 'wrap' }}>
      <TeamsHierarchyLeftRail
        colegios={colegios}
        selectedMateriaId={selectedMateriaId === 'TODOS' ? 'TODAS' : selectedMateriaId}
        allowAll={true}
        onSelectAll={resetFilters}
        selectCombo={(colId, curId, matId) => {
          setSelectedColegioId(colId);
          setSelectedCursoId(curId);
          setSelectedMateriaId(matId);
          setSelectedTareaId('TODAS');
        }}
      />
      <div className="page-container" style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* HEADER PRINCIPAL */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
            <InboxIcon size={22} style={{ color: '#2563EB' }} /> Gestión y Revisión de Entregas
          </h2>
          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
            Centro de revisión, calificación, retroalimentación y seguimiento de visualización académica por colegio, curso y materia.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#8A8886' }} />
            <input
              className="form-control"
              style={{ paddingLeft: 32, height: 36, fontSize: '12.5px', borderRadius: 8 }}
              placeholder="Buscar por estudiante, tarea o matricula..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8' }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            className="btn btn-secondary btn-sm"
            onClick={loadSubmissions}
            disabled={loading}
            title="Recargar entregas"
            style={{ height: 36, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      {/* FILTRO POR TAREA ESPECÍFICA + ALCANCE ACTIVO */}
      <div style={{
        background: '#FFFFFF', borderRadius: 10, border: '1px solid #E2E8F0',
        padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 220 }}>
          <ClipboardList size={15} style={{ color: '#1E3A8A', flexShrink: 0 }} />
          <span style={{ fontSize: 12, fontWeight: 700, color: '#1E293B', whiteSpace: 'nowrap' }}>Tarea:</span>
          <select
            className="form-control"
            value={selectedTareaId}
            onChange={e => setSelectedTareaId(e.target.value)}
            style={{ height: 34, fontSize: 12.5, fontWeight: 600, maxWidth: 420 }}
          >
            <option value="TODAS">— Todas las tareas ({tareasDisponibles.length}) —</option>
            {tareasDisponibles.map(t => (
              <option key={t.id} value={t.id}>{t.titulo}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: '#475569', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, color: '#1E3A8A', background: '#EFF6FF', padding: '2px 8px', borderRadius: 4 }}>
            {selectedColegio ? selectedColegio.colegio_nombre : 'Todos los Colegios'}
          </span>
          {selectedMateria && (
            <span style={{ fontWeight: 700, color: '#3730A3', background: '#EEF2FF', padding: '2px 8px', borderRadius: 4 }}>
              {selectedMateria.materia_nombre}
            </span>
          )}
          <span style={{ fontWeight: 600, color: '#0F172A', background: '#F1F5F9', padding: '2px 10px', borderRadius: 4 }}>
            {filtered.length} entrega{filtered.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* KPI STATS CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 6, background: '#EFF6FF', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <InboxIcon size={18} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#0F172A' }}>{stats.total}</div>
            <div style={{ fontSize: 11.5, color: '#64748B', fontWeight: 600 }}>Total Entregas</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 6, background: '#FFFBEB', color: '#D97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Clock size={18} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#D97706' }}>{stats.pendientes}</div>
            <div style={{ fontSize: 11.5, color: '#92400E', fontWeight: 600 }}>Por Calificar</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 6, background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CheckCircle size={18} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#059669' }}>{stats.calificadas}</div>
            <div style={{ fontSize: 11.5, color: '#065F46', fontWeight: 600 }}>Calificadas</div>
          </div>
        </div>

        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: 6, background: '#FEF2F2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={18} />
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#DC2626' }}>{stats.atrasadas}</div>
            <div style={{ fontSize: 11.5, color: '#991B1B', fontWeight: 600 }}>Con Retraso</div>
          </div>
        </div>
      </div>

      {/* TABS DE ESTADO */}
      <div className="teams-tabs" style={{ marginBottom: 4 }}>
        {[
          { id: 'todas', label: 'Todas las entregas', count: stats.total },
          { id: 'pendientes', label: 'Por calificar', count: stats.pendientes },
          { id: 'calificadas', label: 'Calificadas', count: stats.calificadas },
          { id: 'atrasadas', label: 'Con retraso', count: stats.atrasadas },
        ].map(t => (
          <button
            key={t.id}
            className={`teams-tab ${filter === t.id ? 'active' : ''}`}
            onClick={() => setFilter(t.id)}
          >
            <span>{t.label}</span>
            <span className="teams-tab-badge">{t.count}</span>
          </button>
        ))}
      </div>

      {/* LISTADO DE ENTREGAS */}
      {loading ? (
        <Loading text="Cargando entregas de los estudiantes..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="Sin entregas para mostrar"
          description={search ? `No se encontraron resultados para "${search}".` : 'No hay entregas registradas en los filtros seleccionados.'}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {Object.entries(
            filtered.reduce((acc, ent) => {
              const key = `${ent.colegio_nombre || 'Colegio'}|||${ent.curso_nombre || 'Curso'}|||${ent.materia_nombre || 'Materia'}`;
              if (!acc[key]) acc[key] = { colegio: ent.colegio_nombre || 'Colegio', curso: ent.curso_nombre || 'Curso', materia: ent.materia_nombre || 'Materia', items: [] };
              acc[key].items.push(ent);
              return acc;
            }, {})
          ).map(([gKey, grp]) => (
            <div key={gKey} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
                padding: '8px 14px', background: '#F8FAFC', border: '1px solid #E2E8F0',
                borderLeft: '4px solid #1E3A8A', borderRadius: 8
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#1E3A8A', fontWeight: 700 }}><School size={14} /> {grp.colegio}</span>
                  <span style={{ color: '#94A3B8' }}>›</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#0369A1', fontWeight: 700 }}><GraduationCap size={14} /> {grp.curso}</span>
                  <span style={{ color: '#94A3B8' }}>›</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#3730A3', fontWeight: 700 }}><BookOpen size={14} /> {grp.materia}</span>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', background: '#FFFFFF', border: '1px solid #CBD5E1', padding: '2px 8px', borderRadius: 12 }}>
                  {grp.items.length} {grp.items.length === 1 ? 'entrega' : 'entregas'}
                </span>
              </div>
              {grp.items.map(ent => {
            const isLate = ent.es_tardia || ent.estado === 'ATRASADO';
            const isGraded = !!ent.calificacion || (ent.nota !== null && ent.nota !== undefined);
            const notaVal = ent.calificacion?.nota !== undefined ? ent.calificacion.nota : ent.nota;
            const initials = (ent.estudiante_nombre || 'ES').split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();

            return (
              <div
                key={ent.id || ent.entrega_id || Math.random()}
                className="card"
                style={{
                  padding: '16px 20px',
                  borderRadius: 8,
                  border: isLate ? '1px solid #FECACA' : '1px solid #E2E8F0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                }}
              >
                {/* Cabecera de la tarjeta: Estudiante + Contexto + Estado */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: '50%',
                      background: '#1E3A8A',
                      color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: '13px', flexShrink: 0
                    }}>
                      {initials}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '14px', color: '#0F172A', display: 'flex', alignItems: 'center', gap: 8 }}>
                        {ent.estudiante_nombre}
                        {ent.ha_visto && (
                          <span style={{ fontSize: 11, color: '#059669', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '1px 6px', borderRadius: 4, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Eye size={11} /> Vio la tarea
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '11.5px', color: '#64748B', marginTop: 3, flexWrap: 'wrap' }}>
                        <span>Matrícula: <strong>{ent.estudiante_matricula}</strong></span>
                        <span>&bull;</span>
                        <span style={{ background: '#EFF6FF', color: '#1E3A8A', padding: '1px 6px', borderRadius: 4, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <School size={11} /> {ent.colegio_nombre}
                        </span>
                        <span style={{ background: '#E0F2FE', color: '#0369A1', padding: '1px 6px', borderRadius: 4, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <GraduationCap size={11} /> {ent.curso_nombre}
                        </span>
                        <span style={{ background: '#EEF2FF', color: '#3730A3', padding: '1px 6px', borderRadius: 4, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <BookOpen size={11} /> {ent.materia_nombre}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Estado / Nota */}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {isLate && (
                      <span style={{
                        background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA',
                        padding: '3px 8px', borderRadius: 6, fontSize: 11.5, fontWeight: 700,
                        display: 'inline-flex', alignItems: 'center', gap: 4
                      }}>
                        <Clock size={12} /> Fuera de plazo
                      </span>
                    )}

                    <span className={`badge ${isGraded ? 'badge-calificada' : ent.estado === 'DEVUELTA' ? 'badge-atrasada' : 'badge-en_revision'}`} style={{ fontSize: 12, padding: '4px 10px' }}>
                      {ent.estado === 'EN_REVISION' && isGraded ? 'En revisión (Reabierta)' : isGraded ? 'Calificada' : ent.estado === 'DEVUELTA' ? 'Devuelta para corrección' : 'Pendiente de revisión'}
                    </span>

                    {isGraded && (
                      <span style={{ fontWeight: 800, fontSize: '16px', color: getNoteColor(notaVal), marginLeft: 4 }}>
                        {notaVal}/100
                      </span>
                    )}
                  </div>
                </div>

                {/* Info de la tarea y entrega */}
                <div style={{
                  background: '#F8FAFC', padding: '12px 14px', borderRadius: 8,
                  border: '1px solid #E2E8F0', marginBottom: 12
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1E293B', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ClipboardList size={15} style={{ color: '#2563EB' }} /> {ent.tarea_titulo}
                    </div>
                    {ent.fecha_limite && (
                      <span style={{ fontSize: 11.5, color: '#64748B' }}>
                        Fecha límite: <strong>{ent.fecha_limite}</strong>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 16, fontSize: '12px', color: '#475569', marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Paperclip size={13} style={{ color: '#64748B' }} />
                      Archivo: <strong>{ent.archivo_nombre || 'documento_entrega.pdf'}</strong>
                    </span>
                    <span>&bull;</span>
                    <span>Fecha entrega: <strong>{ent.fecha_entrega}</strong></span>
                    {ent.version > 1 && (
                      <span style={{ background: '#EDE9FE', color: '#6D28D9', padding: '1px 6px', borderRadius: 4, fontWeight: 700, fontSize: 11 }}>
                        Version {ent.version} (Reentregada)
                      </span>
                    )}
                  </div>

                  {ent.observaciones && (
                    <div style={{ marginTop: 8, fontSize: '12px', color: '#475569', fontStyle: 'italic', borderLeft: '3px solid #94A3B8', paddingLeft: 8 }}>
                      Nota del alumno: "{ent.observaciones}"
                    </div>
                  )}

                  {/* Retroalimentacion docente previa */}
                  {(() => {
                    const rawR = ent.calificacion?.retroalimentacion || ent.retroalimentacion;
                    const rText = typeof rawR === 'object' ? (rawR.comentario || '') : (rawR || '');
                    if (!rText) return null;
                    return (
                      <div style={{
                        marginTop: 8, padding: '6px 10px', background: '#ECFDF5',
                        border: '1px solid #A7F3D0', borderRadius: 6, fontSize: '12px', color: '#065F46'
                      }}>
                        <strong>Retroalimentación:</strong> "{rText}"
                      </div>
                    );
                  })()}
                </div>

                {/* BARRA DE ACCIONES Y BOTONES */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                  {/* Botones secundarios (Quién vio la tarea + Ver archivo) */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: 12, padding: '5px 11px', display: 'inline-flex', alignItems: 'center', gap: 6, borderColor: '#3B82F6', color: '#1D4ED8', background: '#EFF6FF' }}
                      onClick={() => setViewsModalTask({ id: ent.tarea_id, titulo: ent.tarea_titulo })}
                      title="Ver qué estudiantes del curso abrieron y leyeron esta tarea"
                    >
                      <Eye size={13} /> Quién vio la tarea
                    </button>

                    {ent.archivo_url && (
                      <a
                        href={ent.archivo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: 12, padding: '5px 11px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        title="Ver o descargar el archivo entregado"
                      >
                        <Download size={13} /> Ver archivo
                      </a>
                    )}
                  </div>

                  {/* Botones principales de revision y calificacion */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {isGraded && (
                      <button
                        className="btn btn-outline btn-sm"
                        style={{
                          fontSize: 12, padding: '5px 10px',
                          borderColor: '#C7D2FE', color: '#4338CA', background: '#EEF2FF',
                          display: 'inline-flex', alignItems: 'center', gap: 5
                        }}
                        onClick={() => setHistoryTarget({
                          student: { id: ent.estudiante_id, nombre_completo: ent.estudiante_nombre },
                          tareaId: ent.tarea_id,
                          tareaTitulo: ent.tarea_titulo
                        })}
                        title="Ver historial de cambios de nota en esta tarea"
                      >
                        <History size={13} /> Historial
                      </button>
                    )}

                    <button
                      className="btn btn-sm"
                      style={{
                        fontSize: 12, padding: '5px 11px',
                        background: '#FFFBEB', color: '#B45309', border: '1px solid #FDE68A',
                        display: 'inline-flex', alignItems: 'center', gap: 5
                      }}
                      onClick={() => setDevolverEntrega(ent)}
                      title="Devolver la tarea para que el estudiante la corrija"
                    >
                      <RotateCcw size={13} /> Devolver para corrección
                    </button>

                    <button
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: 12, padding: '5px 14px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      onClick={() => setGradingEntrega(ent)}
                    >
                      <Award size={14} />
                      {isGraded ? 'Modificar nota' : 'Revisar y calificar'}
                    </button>
                  </div>
                </div>
              </div>
            );
              })}
            </div>
          ))}
        </div>
      )}

      {/* MODAL: SEGUIMIENTO DE LECTURA (QUIEN VIO LA TAREA) */}
      {viewsModalTask && (
        <TareaVistasModal
          tareaId={viewsModalTask.id}
          tareaTitulo={viewsModalTask.titulo}
          onClose={() => setViewsModalTask(null)}
          onGrading={(est) => {
            const ent = submissions.find(s => s.tarea_id === viewsModalTask.id && s.estudiante_id === est.estudiante_id) || {
              id: est.entrega_id,
              entrega_id: est.entrega_id,
              tarea_id: viewsModalTask.id,
              tarea_titulo: viewsModalTask.titulo,
              estudiante_id: est.estudiante_id,
              estudiante_nombre: est.nombre_completo,
              estudiante_matricula: est.matricula,
              archivo_nombre: est.archivo_nombre,
              archivo_url: est.archivo_url,
              fecha_entrega: est.fecha_entrega,
              nota: est.nota,
              retroalimentacion: est.retroalimentacion,
              calificacion: est.calificacion || null,
            };
            if (ent.entrega_id || ent.id) setGradingEntrega(ent);
          }}
        />
      )}

      {/* MODAL: CALIFICAR Y RETROALIMENTAR */}
      <Modal
        open={!!gradingEntrega}
        onClose={() => setGradingEntrega(null)}
        title="Evaluación y Retroalimentación Pedagógica"
      >
        {gradingEntrega && (
          <GradeSubmissionModal
            entrega={gradingEntrega}
            onClose={() => setGradingEntrega(null)}
            onSuccess={(updated) => {
              if (updated) {
                const targetId = updated.entrega_id || gradingEntrega.entrega_id || gradingEntrega.id;
                const newCalId = updated.calificacion_id || updated.id || gradingEntrega.calificacion?.id;
                setSubmissions(prev => prev.map(s => {
                  if ((s.entrega_id || s.id) === targetId) {
                    return {
                      ...s,
                      estado: updated.estado || 'CALIFICADO',
                      nota: updated.nota,
                      retroalimentacion: updated.retroalimentacion ?? s.retroalimentacion,
                      calificacion: {
                        id: newCalId,
                        nota: updated.nota,
                        retroalimentacion: updated.retroalimentacion ?? s.retroalimentacion ?? ''
                      }
                    };
                  }
                  return s;
                }));
              }
              teacherAPI.allSubmissions()
                .then(res => { if (Array.isArray(res)) setSubmissions(res); })
                .catch(console.error);
            }}
          />
        )}
      </Modal>

      {/* MODAL: HISTORIAL DE CAMBIOS DE CALIFICACIÓN */}
      {historyTarget && (
        <Modal
          open={true}
          onClose={() => setHistoryTarget(null)}
          title={`Historial de Calificación — ${historyTarget.student?.nombre_completo || ''}`}
        >
          <AuditHistoryModal
            student={historyTarget.student}
            tareaId={historyTarget.tareaId}
            onClose={() => setHistoryTarget(null)}
          />
        </Modal>
      )}

      {/* MODAL: DEVOLVER ENTREGA */}
      {devolverEntrega && (
        <DevolverEntregaModal
          entrega={devolverEntrega}
          onClose={() => setDevolverEntrega(null)}
          onSuccess={() => loadSubmissions()}
        />
      )}
      </div>
    </div>
  );
}

// ============================================================
// 4. TEACHER GRADEBOOK VIEW (LIBRO DE CALIFICACIONES)
// ============================================================
// ============================================================
// MODAL: ANALÍTICA NUMÉRICA AVANZADA DEL ESTUDIANTE
// ============================================================
function ModalAnaliticaEstudiante({ student, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [xEval, setXEval] = useState('');

  const loadData = (evalParam = null) => {
    setLoading(true);
    setError('');
    const params = evalParam !== null ? { x_eval: evalParam } : {};
    analisisNumericoAPI.estudianteAnalisis(student.id, params)
      .then(res => setData(res))
      .catch(err => setError(err.message || 'Error al obtener análisis numérico'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (student?.id) loadData();
  }, [student?.id]);

  const a = data?.analisis_numerico || {};
  const reg = a.regresion_lineal;
  const lag = a.lagrange;
  const extrap = a.extrapolacion;
  const irecTrap = a.irec_trapecio;
  const irecSimp = a.irec_simpson;
  const newton = a.newton_raphson;

  return (
    <div style={{ maxHeight: '80vh', overflowY: 'auto', padding: '4px 2px' }}>
      {/* Header Info */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid #E2E8F0', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#0F172A' }}>{student.nombre_completo}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {student.matricula} · {student.grado} "{student.paralelo}"
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: '#64748B' }}>Promedio Oficial</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: getNoteColor(student.promedio ?? 0) }}>
            {student.promedio ?? 0}/100
          </div>
        </div>
      </div>

      {loading ? (
        <Loading text="Calculando métodos de análisis numérico (Mínimos Cuadrados, Lagrange, Trapecio, Newton-Raphson)..." />
      ) : error ? (
        <div style={{ padding: 14, background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, color: '#DC2626', fontSize: 13 }}>
          {error}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. Mínimos Cuadrados (Regresión Lineal) */}
          <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0369A1', display: 'flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={15} /> 1. Regresión Lineal por Mínimos Cuadrados
              </div>
              {reg?.valido && (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 10,
                  background: reg.pendiente_b >= 0 ? '#DCFCE7' : '#FEE2E2',
                  color: reg.pendiente_b >= 0 ? '#15803D' : '#B91C1C'
                }}>
                  {reg.tendencia}
                </span>
              )}
            </div>

            {reg?.valido ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 8 }}>
                  <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>ECUACIÓN DE AJUSTE</div>
                    <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: '#0F172A', marginTop: 2 }}>{reg.ecuacion_recta}</div>
                  </div>
                  <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>COEFICIENTE R²</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>{reg.coeficiente_determinacion_r2} (r={reg.coeficiente_correlacion_r})</div>
                  </div>
                  <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>PENDIENTE (TASA)</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: reg.pendiente_b >= 0 ? '#16A34A' : '#DC2626', marginTop: 2 }}>
                      {reg.pendiente_b > 0 ? `+${reg.pendiente_b}` : reg.pendiente_b} pts/tarea
                    </div>
                  </div>
                  <div style={{ background: '#FFFFFF', padding: 10, borderRadius: 6, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>PROYECCIÓN PRÓXIMA</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#7C3AED', marginTop: 2 }}>~ {reg.proyeccion_estimada} pts</div>
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: '#475569', background: '#FFFFFF', padding: '8px 12px', borderRadius: 6, border: '1px solid #E2E8F0' }}>
                  💬 <strong>Diagnóstico:</strong> {reg.diagnostico}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#64748B' }}>{reg?.mensaje || 'Insuficientes datos para regresión.'}</div>
            )}
          </div>

          {/* 2. Interpolación de Lagrange */}
          <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4338CA', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Compass size={15} /> 2. Interpolación Polinomial de Lagrange (Estimación Intermedia)
            </div>

            {lag?.valido ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div style={{ fontSize: 12, color: '#334155' }}>
                    Punto evaluado: <strong>x = {lag.x_evaluado}</strong> · Grado del polinomio: <strong>{lag.grado_polinomio}</strong>
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#4338CA', marginLeft: 'auto' }}>
                    Valor interpolado estimado: {lag.valor_interpolado} pts
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="number"
                    step="0.5"
                    className="form-control"
                    style={{ width: 140, height: 30, fontSize: 12 }}
                    placeholder="Evaluar en x..."
                    value={xEval}
                    onChange={(e) => setXEval(e.target.value)}
                  />
                  <button
                    className="btn btn-outline btn-sm"
                    style={{ fontSize: 11, height: 30 }}
                    onClick={() => { if (xEval) loadData(Number(xEval)); }}
                  >
                    Recalcular Lagrange
                  </button>
                  <span style={{ fontSize: 10.5, color: '#94A3B8' }}>
                    * Estimación pedagógica continua, no constituye nota oficial.
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: '#64748B' }}>{lag?.mensaje || 'Insuficientes notas para interpolar.'}</div>
            )}
          </div>

          {/* 3. Extrapolación Acotada */}
          {extrap?.valido && (
            <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#B45309', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Sparkles size={15} /> 3. Extrapolación de Rendimiento Acotada [0, 100]
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {(Array.isArray(extrap.proyecciones) ? extrap.proyecciones : []).map((p, i) => (
                  <div key={i} style={{ background: '#FFFFFF', padding: '8px 12px', borderRadius: 6, border: '1px solid #E2E8F0', flex: 1, minWidth: 160 }}>
                    <div style={{ fontSize: 11, color: '#64748B' }}>Periodo Futuro (x = {p.periodo_evaluacion})</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: getNoteColor(p.calificacion_proyectada), marginTop: 2 }}>
                      {p.calificacion_proyectada} / 100
                    </div>
                    {p.limite_alcanzado && (
                      <div style={{ fontSize: 10, color: '#DC2626' }}>Cota física aplicada</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Integración Numérica (IREC) & Newton-Raphson */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            {/* Trapecio IREC */}
            <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0F766E', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Activity size={15} /> 4. Índice IREC (Trapecio Compuesto)
              </div>
              {irecTrap?.valido ? (
                <div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#0F766E' }}>
                    {irecTrap.rendimiento_medio_continuo} <span style={{ fontSize: 12, fontWeight: 500, color: '#64748B' }}>pts continuos</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                    Área bajo la curva: <strong>{irecTrap.area_total_acumulada}</strong> en {irecTrap.tiempo_total_semanas} etapas.
                  </div>
                  <div style={{ fontSize: 11, color: '#0F766E', marginTop: 2 }}>
                    ✓ {irecTrap.interpretacion}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#64748B' }}>{irecTrap?.mensaje || 'Insuficientes etapas para integrar.'}</div>
              )}
            </div>

            {/* Newton-Raphson Nivelación */}
            <div style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#7E22CE', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Target size={15} /> 5. Nivelación con Newton-Raphson
              </div>
              {newton?.valido ? (
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#7E22CE' }}>
                    Semana ~ {newton.semana_nivelacion}
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 4 }}>
                    Estimación para alcanzar {newton.nota_objetivo} pts con modelo logístico de aprendizaje ({newton.total_iteraciones} iteraciones).
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#64748B' }}>
                  {student.promedio >= 70 ? 'El estudiante ya supera la cota de 70 pts.' : 'Modelo no requerido o datos limitados.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// SHARED HIERARCHY HOOK & BAR: COLEGIO -> CURSO -> MATERIA
// ============================================================
function useDocenteEstructura({ allowAllMaterias = false } = {}) {
  const [colegios, setColegios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedColegioId, setSelectedColegioId] = useState('');
  const [selectedCursoId, setSelectedCursoId] = useState('');
  const [selectedMateriaId, setSelectedMateriaId] = useState('');
  const selectionRef = useRef({ col: '', cur: '', mat: '' });

  useEffect(() => {
    selectionRef.current = { col: selectedColegioId, cur: selectedCursoId, mat: selectedMateriaId };
  }, [selectedColegioId, selectedCursoId, selectedMateriaId]);

  const loadEstructura = useCallback(() => {
    setLoading(true);
    setError('');
    return apiFetch('/api/v2/docente/lista-excel/')
      .then(res => {
        const cols = Array.isArray(res?.colegios) ? res.colegios : [];
        setColegios(cols);
        if (cols.length > 0) {
          const { col, cur, mat } = selectionRef.current;
          const activeCol = cols.find(c => String(c.colegio_id) === String(col))
            || cols.find(c => (c.colegio_nombre || '').includes('Simón Bolívar'))
            || cols[0];
          setSelectedColegioId(String(activeCol.colegio_id));
          const cursos = activeCol.cursos || [];
          if (cursos.length > 0) {
            const activeCur = cursos.find(cu => String(cu.curso_id) === String(cur)) || cursos[0];
            setSelectedCursoId(String(activeCur.curso_id));
            const materias = activeCur.materias || [];
            if (allowAllMaterias && (!mat || mat === 'TODAS')) {
              setSelectedMateriaId('TODAS');
            } else if (materias.length > 0) {
              const activeMat = materias.find(m => String(m.materia_id) === String(mat)) || materias[0];
              setSelectedMateriaId(String(activeMat.materia_id));
            }
          }
        }
      })
      .catch(err => {
        console.error(err);
        setError(err?.message || 'Error al cargar la estructura académica.');
      })
      .finally(() => setLoading(false));
  }, [allowAllMaterias]);

  useEffect(() => {
    loadEstructura();
  }, [loadEstructura]);

  const colegioActual = useMemo(
    () => colegios.find(c => String(c.colegio_id) === String(selectedColegioId)) || colegios[0] || null,
    [colegios, selectedColegioId]
  );

  const cursosDisponibles = useMemo(() => colegioActual?.cursos || [], [colegioActual]);

  const cursoActual = useMemo(
    () => cursosDisponibles.find(c => String(c.curso_id) === String(selectedCursoId)) || cursosDisponibles[0] || null,
    [cursosDisponibles, selectedCursoId]
  );

  const materiasDisponibles = useMemo(() => cursoActual?.materias || [], [cursoActual]);

  const materiaActual = useMemo(() => {
    if (allowAllMaterias && selectedMateriaId === 'TODAS') return null;
    return materiasDisponibles.find(m => String(m.materia_id) === String(selectedMateriaId)) || materiasDisponibles[0] || null;
  }, [materiasDisponibles, selectedMateriaId, allowAllMaterias]);

  const onSelectColegio = (val) => {
    setSelectedColegioId(val);
    const col = colegios.find(c => String(c.colegio_id) === String(val));
    const firstCur = col?.cursos?.[0];
    setSelectedCursoId(firstCur ? String(firstCur.curso_id) : '');
    if (allowAllMaterias) {
      setSelectedMateriaId('TODAS');
    } else {
      const firstMat = firstCur?.materias?.[0];
      setSelectedMateriaId(firstMat ? String(firstMat.materia_id) : '');
    }
  };

  const onSelectCurso = (val) => {
    setSelectedCursoId(val);
    const cur = cursosDisponibles.find(c => String(c.curso_id) === String(val));
    if (allowAllMaterias) {
      setSelectedMateriaId('TODAS');
    } else {
      const firstMat = cur?.materias?.[0];
      setSelectedMateriaId(firstMat ? String(firstMat.materia_id) : '');
    }
  };

  const onSelectMateria = (val) => {
    setSelectedMateriaId(val);
  };

  const selectCombo = (colId, curId, matId) => {
    setSelectedColegioId(String(colId));
    setSelectedCursoId(String(curId));
    setSelectedMateriaId(String(matId));
  };

  const mapStudent = useCallback((est, cur, matNombre = '') => ({
    id: est.estudiante_id,
    nombre_completo: String(est.nombre || 'Estudiante'),
    matricula: String(est.ru || `RU-${est.estudiante_id}`),
    email: String(est.email || ''),
    grado: cur?.grado || cur?.curso_nombre || '',
    paralelo: cur?.paralelo || '',
    materia_nombre: matNombre,
    tareas_entregadas: est.tareas_entregadas || 0,
    tareas_asignadas: est.total_tareas || 0,
    tareas_pendientes: est.tareas_pendientes || 0,
    porcentaje_cumplimiento: est.porcentaje_cumplimiento || 0,
    promedio: est.promedio ?? 0,
    estado_academico: est.estado_academico || 'En Curso',
    riesgo_academico: Boolean(est.en_riesgo),
    nivel_riesgo: est.nivel_riesgo,
    factores_riesgo: est.factores_riesgo || [],
    calificaciones: est.calificaciones || [],
    evaluacion_ia_promedio: est.evaluacion_ia_promedio ?? null,
  }), []);

  const students = useMemo(() => {
    if (!cursoActual) return [];
    if (materiaActual) {
      return (materiaActual.estudiantes || []).map(est => mapStudent(est, cursoActual, materiaActual.materia_nombre));
    }
    if (allowAllMaterias && selectedMateriaId === 'TODAS') {
      return materiasDisponibles.flatMap(mat =>
        (mat.estudiantes || []).map(est => mapStudent(est, cursoActual, mat.materia_nombre))
      );
    }
    return [];
  }, [cursoActual, materiaActual, materiasDisponibles, selectedMateriaId, allowAllMaterias, mapStudent]);

  return {
    colegios,
    cursosDisponibles,
    materiasDisponibles,
    colegioActual,
    cursoActual,
    materiaActual,
    selectedColegioId,
    selectedCursoId,
    selectedMateriaId,
    onSelectColegio,
    onSelectCurso,
    onSelectMateria,
    selectCombo,
    students,
    loading,
    error,
    reload: loadEstructura
  };
}

function getTeacherSubjectBadge(materia) {
  const m = (materia || '').toLowerCase();
  if (m.includes('matemática') || m.includes('algebra') || m.includes('calculo')) return { initials: 'MAT', bg: '#D83B01' };
  if (m.includes('física') || m.includes('fisica')) return { initials: 'FIS', bg: '#4F46E5' };
  if (m.includes('química') || m.includes('quimica')) return { initials: 'QMC', bg: '#059669' };
  if (m.includes('biología') || m.includes('biologia')) return { initials: 'BIO', bg: '#0D9488' };
  if (m.includes('lenguaje') || m.includes('literatura')) return { initials: 'LIT', bg: '#7C3AED' };
  if (m.includes('social') || m.includes('historia')) return { initials: 'SOC', bg: '#D97706' };
  const words = (materia || 'M').trim().split(/\s+/);
  const initials = words.length > 1 ? (words[0][0] + words[1][0]).toUpperCase() : words[0].slice(0, 3).toUpperCase();
  return { initials, bg: '#1E3A8A' };
}

function TeamsHierarchyLeftRail({ colegios, selectedMateriaId, selectCombo, allowAll = false, onSelectAll }) {
  if (!colegios || colegios.length === 0) return null;
  const isAll = allowAll && (!selectedMateriaId || selectedMateriaId === 'TODAS' || selectedMateriaId === 'TODOS');
  return (
    <div style={{
      width: 260,
      flexShrink: 0,
      background: '#FFFFFF',
      borderRight: '1px solid #E2E8F0',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <div style={{ padding: '14px 14px 10px', borderBottom: '1px solid #F1F5F9' }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0F172A' }}>
          Colegios y Materias
        </div>
        <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
          Selecciona una materia
        </div>
      </div>

      <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
        {allowAll && onSelectAll && (
          <button
            onClick={onSelectAll}
            style={{
              display: 'flex', alignItems: 'center', gap: 9, padding: '8px 10px',
              borderRadius: 8, border: 'none',
              borderLeft: isAll ? '3px solid #1E3A8A' : '3px solid transparent',
              background: isAll ? '#EFF6FF' : 'transparent',
              cursor: 'pointer', textAlign: 'left', width: '100%'
            }}
          >
            <div style={{
              width: 30, height: 30, borderRadius: 6, background: '#1E3A8A',
              color: '#FFFFFF', fontSize: 10, fontWeight: 800,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              ALL
            </div>
            <div style={{ fontSize: 12.5, fontWeight: isAll ? 700 : 600, color: isAll ? '#1E3A8A' : '#1E293B' }}>
              Todas las materias
            </div>
          </button>
        )}
        {colegios.map(col => (
          <div key={col.colegio_id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              padding: '4px 8px', fontSize: 10.5, fontWeight: 800,
              color: '#1E3A8A', textTransform: 'uppercase'
            }}>
              <School size={12} style={{ flexShrink: 0 }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={col.colegio_nombre}>
                {col.colegio_nombre}
              </span>
            </div>

            {(col.cursos || []).flatMap(cur =>
              (cur.materias || []).map(mat => {
                const isSelected = String(mat.materia_id) === String(selectedMateriaId);
                const badge = getTeacherSubjectBadge(mat.materia_nombre);
                return (
                  <button
                    key={`${cur.curso_id}-${mat.materia_id}`}
                    onClick={() => selectCombo(col.colegio_id, cur.curso_id, mat.materia_id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 9, padding: '8px 9px',
                      borderRadius: 8, border: 'none',
                      borderLeft: isSelected ? '3px solid #1E3A8A' : '3px solid transparent',
                      background: isSelected ? '#EFF6FF' : 'transparent',
                      cursor: 'pointer', textAlign: 'left', width: '100%',
                      transition: 'all 0.12s ease'
                    }}
                    onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#F8FAFC'; }}
                    onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{
                      width: 30, height: 30, borderRadius: 6, background: badge.bg,
                      color: '#FFFFFF', fontSize: 10, fontWeight: 800,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                    }}>
                      {badge.initials}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{
                        fontSize: 12.5, fontWeight: isSelected ? 700 : 600,
                        color: isSelected ? '#1E3A8A' : '#1E293B',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}>
                        {mat.materia_nombre}
                      </div>
                      <div style={{
                        fontSize: 10.5, color: '#64748B',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}>
                        {cur.curso_nombre} · {mat.total_estudiantes || 0} est.
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DocenteHierarchySelectorBar({
  colegios, cursosDisponibles, materiasDisponibles,
  selectedColegioId, selectedCursoId, selectedMateriaId,
  onSelectColegio, onSelectCurso, onSelectMateria,
  allowAllMaterias = false
}) {
  if (!colegios || colegios.length === 0) return null;
  return (
    <div style={{
      background: '#FFFFFF', borderRadius: 10, border: '1.5px solid #E2E8F0',
      padding: '14px 18px', marginBottom: 16, boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
      display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12
    }}>
      <div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#1E3A8A', marginBottom: 5 }}>
          <School size={13} /> Colegio
        </label>
        <select
          className="form-control"
          style={{ height: 36, fontSize: 12.5, fontWeight: 600, background: '#F8FAFC', border: '1px solid #CBD5E1' }}
          value={selectedColegioId}
          onChange={e => onSelectColegio(e.target.value)}
        >
          {colegios.map(c => (
            <option key={c.colegio_id} value={String(c.colegio_id)}>{c.colegio_nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#0369A1', marginBottom: 5 }}>
          <GraduationCap size={13} /> Curso / Paralelo
        </label>
        <select
          className="form-control"
          style={{ height: 36, fontSize: 12.5, fontWeight: 600, background: '#F8FAFC', border: '1px solid #CBD5E1' }}
          value={selectedCursoId}
          onChange={e => onSelectCurso(e.target.value)}
        >
          {cursosDisponibles.map(cur => (
            <option key={cur.curso_id} value={String(cur.curso_id)}>{cur.curso_nombre}</option>
          ))}
        </select>
      </div>

      <div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#059669', marginBottom: 5 }}>
          <BookOpen size={13} /> Materia
        </label>
        <select
          className="form-control"
          style={{ height: 36, fontSize: 12.5, fontWeight: 600, background: '#F8FAFC', border: '1px solid #CBD5E1' }}
          value={selectedMateriaId}
          onChange={e => onSelectMateria(e.target.value)}
        >
          {allowAllMaterias && <option value="TODAS">— Todas las materias del curso —</option>}
          {materiasDisponibles.map(m => (
            <option key={m.materia_id} value={String(m.materia_id)}>{m.materia_nombre}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function TeacherGradebookView({ onNavigate, embedded = false, onOpenPlanilla = null }) {
  const {
    colegios, colegioActual, cursoActual, materiaActual,
    selectedMateriaId, selectCombo,
    students, loading, error: estructuraError, reload
  } = useDocenteEstructura();

  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('todos'); // 'todos' | 'excelente' | 'aprobado' | 'riesgo' | 'sin_notas'
  const [ordenarPor, setOrdenarPor] = useState('nombre'); // 'nombre' | 'promedio_desc' | 'promedio_asc' | 'cumplimiento_asc'
  const [reportStudent, setReportStudent] = useState(null);
  const [analisisStudent, setAnalisisStudent] = useState(null);
  const [gradesStudent, setGradesStudent] = useState(null);
  const [boletinStudent, setBoletinStudent] = useState(null);
  const [auditStudent, setAuditStudent] = useState(null);
  const [showGeneralAudit, setShowGeneralAudit] = useState(false);

  const exportToCSV = () => {
    if (!students || students.length === 0) return;
    const headers = ['Estudiante', 'RUDE / Matricula', 'Colegio', 'Curso', 'Materia', 'Tareas Entregadas', 'Tareas Asignadas', 'Tareas Pendientes', 'Cumplimiento %', 'Promedio', 'Estado'];
    const rows = students.map(s => [
      `"${s.nombre_completo || ''}"`,
      `"${s.matricula || ''}"`,
      `"${colegioActual?.colegio_nombre || ''}"`,
      `"${cursoActual?.curso_nombre || ''}"`,
      `"${materiaActual?.materia_nombre || ''}"`,
      s.tareas_entregadas || 0,
      s.tareas_asignadas || 0,
      s.tareas_pendientes || 0,
      s.porcentaje_cumplimiento || 0,
      s.promedio || 0,
      `"${s.estado_academico || ''}"`
    ]);
    const csvContent = '\ufeff' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const matSlug = (materiaActual?.materia_nombre || 'Materia').replace(/\s+/g, '_');
    link.setAttribute('download', `Notas_${matSlug}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const kpis = useMemo(() => {
    const total = students.length;
    const conNota = students.filter(s => (s.promedio ?? 0) > 0 || (s.estado_academico && s.estado_academico !== 'Sin notas'));
    const promCurso = conNota.length > 0
      ? (conNota.reduce((acc, s) => acc + Number(s.promedio || 0), 0) / conNota.length).toFixed(1)
      : '—';
    const excelentes = students.filter(s => s.estado_academico === 'Excelente').length;
    const aprobados = students.filter(s => s.estado_academico === 'Aprobado' || s.estado_academico === 'Excelente').length;
    const riesgo = students.filter(s => s.riesgo_academico || s.estado_academico === 'En riesgo').length;
    const sinNotas = students.filter(s => s.estado_academico === 'Sin notas').length;
    const cumplimiento = total > 0
      ? Math.round(students.reduce((acc, s) => acc + Number(s.porcentaje_cumplimiento || 0), 0) / total)
      : 0;
    return { total, promCurso, excelentes, aprobados, riesgo, sinNotas, cumplimiento };
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = students.filter(s => {
      const matchSearch = !q ||
        String(s.nombre_completo || '').toLowerCase().includes(q) ||
        String(s.matricula || '').toLowerCase().includes(q) ||
        String(s.email || '').toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (estadoFiltro === 'excelente') return s.estado_academico === 'Excelente';
      if (estadoFiltro === 'aprobado') return s.estado_academico === 'Aprobado' || s.estado_academico === 'Excelente';
      if (estadoFiltro === 'riesgo') return s.riesgo_academico || s.estado_academico === 'En riesgo';
      if (estadoFiltro === 'sin_notas') return s.estado_academico === 'Sin notas';
      return true;
    });

    return [...list].sort((a, b) => {
      if (ordenarPor === 'promedio_desc') return (b.promedio ?? -1) - (a.promedio ?? -1);
      if (ordenarPor === 'promedio_asc') return (a.promedio ?? 999) - (b.promedio ?? 999);
      if (ordenarPor === 'cumplimiento_asc') return (a.porcentaje_cumplimiento ?? 999) - (b.porcentaje_cumplimiento ?? 999);
      return String(a.nombre_completo || '').localeCompare(String(b.nombre_completo || ''));
    });
  }, [students, search, estadoFiltro, ordenarPor]);

  const getScoreBadgeStyle = (s) => {
    const sinNota = s.estado_academico === 'Sin notas' && !(s.promedio > 0);
    if (sinNota) return { bg: '#F8FAFC', color: '#64748B', border: '#E2E8F0', label: 'Sin notas' };
    const n = Number(s.promedio || 0);
    if (n >= 90) return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', label: `${n}/100` };
    if (n >= 51) return { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: `${n}/100` };
    return { bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA', label: `${n}/100` };
  };

  const getEstadoPill = (s) => {
    const est = s.estado_academico || 'Sin notas';
    if (est === 'Excelente') return { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', dot: '#10B981' };
    if (est === 'Aprobado') return { bg: '#EFF6FF', color: '#1E40AF', border: '#BFDBFE', dot: '#3B82F6' };
    if (est === 'En riesgo' || s.riesgo_academico) return { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA', dot: '#EF4444' };
    return { bg: '#F8FAFC', color: '#475569', border: '#E2E8F0', dot: '#94A3B8' };
  };

  return (
    <div style={{ display: 'flex', minHeight: embedded ? 'auto' : 'calc(100vh - 64px)', background: '#F8FAFC', flexWrap: 'wrap' }}>
      <TeamsHierarchyLeftRail
        colegios={colegios}
        selectedMateriaId={selectedMateriaId}
        selectCombo={selectCombo}
      />
      <div className="page-container" style={{ flex: 1, minWidth: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Encabezado Ejecutivo */}
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: 12,
          padding: '16px 20px',
          boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
              {colegioActual?.colegio_nombre && (
                <span style={{ background: '#EFF6FF', color: '#1E3A8A', padding: '2px 8px', borderRadius: 6, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <School size={12} /> {colegioActual.colegio_nombre}
                </span>
              )}
              {cursoActual?.curso_nombre && (
                <span style={{ background: '#E0F2FE', color: '#0369A1', padding: '2px 8px', borderRadius: 6, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <GraduationCap size={12} /> {cursoActual.curso_nombre}
                </span>
              )}
              {materiaActual?.materia_nombre && (
                <span style={{ background: '#EEF2FF', color: '#4338CA', padding: '2px 8px', borderRadius: 6, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <BookOpen size={12} /> {materiaActual.materia_nombre}
                </span>
              )}
            </div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', margin: '0 0 2px', letterSpacing: '-0.01em' }}>
                {materiaActual ? `Resultados y Notas — ${materiaActual.materia_nombre}` : 'Resultados y Notas'}
              </h2>
              <p style={{ fontSize: '12.5px', color: '#64748B', margin: 0 }}>
                Libro oficial de calificaciones, boletines trimestrales, historial de auditoría y seguimiento académico.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={reload}
              disabled={loading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, height: 34 }}
              title="Actualizar promedios y calificaciones"
            >
              <RefreshCw size={13} /> Actualizar
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setShowGeneralAudit(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 34, color: '#4338CA', borderColor: '#C7D2FE', background: '#EEF2FF', fontWeight: 700 }}
              title="Ver historial de auditoría de calificaciones de esta materia/curso"
            >
              <History size={13} /> Auditoría
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={exportToCSV}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 34, fontWeight: 600 }}
              title="Descargar tabla de esta materia en formato CSV compatible con Excel"
            >
              <Download size={13} /> Exportar Excel
            </button>

            {cursoActual?.curso_id && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => window.open(`/api/v2/cursos/${cursoActual.curso_id}/boletin-pdf/`, '_blank')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 34, color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5', fontWeight: 700 }}
                title="Descargar cuadro oficial del curso en PDF"
              >
                <FileText size={13} /> PDF Curso
              </button>
            )}

            {!embedded && (onOpenPlanilla || onNavigate) && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => (onOpenPlanilla ? onOpenPlanilla() : onNavigate('resultados'))}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, height: 34, background: '#1E3A8A', fontWeight: 700 }}
              >
                <FileSpreadsheet size={13} /> Ir a Planilla Excel
              </button>
            )}
          </div>
        </div>

        {/* Tarjetas KPI de Resumen Académico */}
        {!loading && students.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Estudiantes</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>{kpis.total}</div>
              </div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#F1F5F9', color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Users size={18} />
              </div>
            </div>

            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#1E40AF', textTransform: 'uppercase' }}>Promedio Curso</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#1E3A8A', marginTop: 2 }}>
                  {kpis.promCurso}<span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>/100</span>
                </div>
              </div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#DBEAFE', color: '#1E40AF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Award size={18} />
              </div>
            </div>

            <div style={{ background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#065F46', textTransform: 'uppercase' }}>Aprobados (≥51)</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#047857', marginTop: 2 }}>
                  {kpis.aprobados} <span style={{ fontSize: 12, fontWeight: 600 }}>({kpis.total ? Math.round((kpis.aprobados / kpis.total) * 100) : 0}%)</span>
                </div>
              </div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#D1FAE5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle size={18} />
              </div>
            </div>

            <div style={{
              background: kpis.riesgo > 0 ? '#FEF2F2' : '#FFFFFF',
              border: kpis.riesgo > 0 ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
              borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: kpis.riesgo > 0 ? '#B91C1C' : '#64748B', textTransform: 'uppercase' }}>En Riesgo</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: kpis.riesgo > 0 ? '#B91C1C' : '#475569', marginTop: 2 }}>{kpis.riesgo}</div>
              </div>
              <div style={{
                width: 38, height: 38, borderRadius: 10,
                background: kpis.riesgo > 0 ? '#FEE2E2' : '#F1F5F9',
                color: kpis.riesgo > 0 ? '#DC2626' : '#64748B',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <AlertTriangle size={18} />
              </div>
            </div>

            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Cumplimiento</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#4F46E5', marginTop: 2 }}>{kpis.cumplimiento}%</div>
              </div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#EEF2FF', color: '#4338CA', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <TrendingUp size={18} />
              </div>
            </div>
          </div>
        )}

        {estructuraError && (
          <Alert type="error">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span>{estructuraError}</span>
              <button className="btn btn-secondary btn-sm" onClick={reload}>
                Reintentar
              </button>
            </div>
          </Alert>
        )}

        {loading ? (
          <Loading text="Cargando calificaciones de la materia..." />
        ) : students.length === 0 ? (
          <EmptyState
            icon={Award}
            title="Sin estudiantes en esta materia"
            description="Selecciona otro colegio, curso o materia para visualizar los resultados."
          />
        ) : (
          <div style={{
            background: '#FFFFFF',
            borderRadius: 12,
            border: '1px solid #E2E8F0',
            boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
            overflow: 'hidden'
          }}>
            {/* Sub-barra de filtros, búsqueda y ordenamiento */}
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid #E2E8F0',
              background: '#FAFAFA',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: 240 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#8A8886' }} />
                  <input
                    className="form-control"
                    style={{ paddingLeft: 30, height: 34, fontSize: '12.5px', borderRadius: 7 }}
                    placeholder="Buscar estudiante o RUDE..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <select
                  className="form-control"
                  value={ordenarPor}
                  onChange={e => setOrdenarPor(e.target.value)}
                  style={{ height: 34, fontSize: 12, width: 'auto', minWidth: 165, borderRadius: 7, fontWeight: 600, color: '#334155' }}
                  aria-label="Ordenar estudiantes"
                >
                  <option value="nombre">Orden: Alfabético (A-Z)</option>
                  <option value="promedio_desc">Orden: Mayor Promedio</option>
                  <option value="promedio_asc">Orden: Menor Promedio</option>
                  <option value="cumplimiento_asc">Orden: Menor Cumplimiento</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { id: 'todos', label: 'Todos', count: kpis.total, color: '#475569' },
                  { id: 'excelente', label: 'Excelentes', count: kpis.excelentes, color: '#059669' },
                  { id: 'aprobado', label: 'Aprobados', count: kpis.aprobados, color: '#1D4ED8' },
                  { id: 'riesgo', label: 'En Riesgo', count: kpis.riesgo, color: '#DC2626' },
                  { id: 'sin_notas', label: 'Sin Notas', count: kpis.sinNotas, color: '#64748B' },
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEstadoFiltro(f.id)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 7,
                      border: estadoFiltro === f.id ? `1.5px solid ${f.color}` : '1px solid #CBD5E1',
                      background: estadoFiltro === f.id ? '#FFFFFF' : '#F1F5F9',
                      color: estadoFiltro === f.id ? f.color : '#475569',
                      fontSize: 11.5,
                      fontWeight: estadoFiltro === f.id ? 700 : 500,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <span>{f.label}</span>
                    <span style={{
                      background: estadoFiltro === f.id ? f.color : '#E2E8F0',
                      color: estadoFiltro === f.id ? '#FFFFFF' : '#475569',
                      fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 8
                    }}>
                      {f.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748B' }}>
                <Search size={30} style={{ margin: '0 auto 8px', color: '#CBD5E1', display: 'block' }} />
                <p style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>Ningún estudiante coincide con este filtro.</p>
                <button className="btn btn-secondary btn-sm" onClick={() => { setSearch(''); setEstadoFiltro('todos'); }}>
                  Ver todos los estudiantes
                </button>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="teams-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0' }}>
                      <th style={{ width: 42, textAlign: 'center', fontSize: 11, color: '#64748B' }}>#</th>
                      <th style={{ minWidth: 220 }}>Estudiante</th>
                      <th style={{ minWidth: 130 }}>RUDE · Curso</th>
                      <th style={{ minWidth: 150, textAlign: 'center' }}>Actividades</th>
                      <th style={{ minWidth: 140 }}>Cumplimiento</th>
                      <th style={{ minWidth: 110, textAlign: 'center' }}>Promedio</th>
                      <th style={{ minWidth: 110, textAlign: 'center' }}>Rendimiento</th>
                      <th style={{ textAlign: 'center', minWidth: 320 }}>Acciones Académicas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((s, idx) => {
                      const scoreStyle = getScoreBadgeStyle(s);
                      const pill = getEstadoPill(s);
                      const initials = String(s.nombre_completo || 'ES').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

                      return (
                        <tr key={s.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: '#94A3B8' }}>
                            {idx + 1}
                          </td>

                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{
                                width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                                background: pill.bg, color: pill.color, border: `1px solid ${pill.border}`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 800, fontSize: 12
                              }}>
                                {initials || 'E'}
                              </div>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>{s.nombre_completo}</div>
                                <div style={{ fontSize: 11, color: '#64748B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
                                  {s.email || s.matricula}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                              <span style={{ fontFamily: 'monospace', fontSize: 11, background: '#F1F5F9', color: '#334155', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                                {s.matricula}
                              </span>
                              <span style={{ fontSize: 11, color: '#64748B' }}>
                                {s.paralelo ? `${s.grado} "${s.paralelo}"` : s.grado}
                              </span>
                            </div>
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, background: '#ECFDF5', color: '#047857', padding: '2px 7px', borderRadius: 6, border: '1px solid #A7F3D0' }}>
                                ✓ {s.tareas_entregadas}/{s.tareas_asignadas}
                              </span>
                              {s.tareas_pendientes > 0 && (
                                <span style={{ fontSize: 11, fontWeight: 700, background: '#FFF7ED', color: '#C2410C', padding: '2px 7px', borderRadius: 6, border: '1px solid #FED7AA' }}>
                                  {s.tareas_pendientes} pend.
                                </span>
                              )}
                            </div>
                          </td>

                          <td style={{ width: 145 }}>
                            <ProgressBar value={s.porcentaje_cumplimiento} color={s.porcentaje_cumplimiento >= 80 ? 'success' : 'warning'} height={6} showLabel />
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <span style={{
                              display: 'inline-block',
                              background: scoreStyle.bg,
                              color: scoreStyle.color,
                              border: `1.5px solid ${scoreStyle.border}`,
                              borderRadius: 8,
                              padding: '4px 10px',
                              fontWeight: 800,
                              fontSize: 13
                            }}>
                              {scoreStyle.label}
                            </span>
                          </td>

                          <td style={{ textAlign: 'center' }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              background: pill.bg, color: pill.color, border: `1px solid ${pill.border}`,
                              borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap'
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: pill.dot }} />
                              {s.estado_academico || 'Sin notas'}
                            </span>
                          </td>

                          <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ height: 28, fontSize: 11, padding: '0 9px', display: 'inline-flex', alignItems: 'center', gap: 4, background: '#1E3A8A', borderRadius: 6, fontWeight: 700 }}
                                onClick={() => setGradesStudent(s)}
                                title="Gestionar y corregir calificaciones del estudiante"
                              >
                                <Edit size={11} /> Notas
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5', borderRadius: 6, fontWeight: 600 }}
                                onClick={() => setBoletinStudent(s)}
                                title="Gestionar, previsualizar y versionar boletín trimestral"
                              >
                                <FileCheck size={11} /> Boletín
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#4338CA', borderColor: '#C7D2FE', background: '#F5F3FF', borderRadius: 6, fontWeight: 600 }}
                                onClick={() => setAuditStudent(s)}
                                title="Historial de modificaciones de notas de este estudiante"
                              >
                                <History size={11} /> Auditoría
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#0284C7', borderColor: '#BAE6FD', background: '#F0F9FF', borderRadius: 6, fontWeight: 600 }}
                                onClick={() => setAnalisisStudent(s)}
                                title="Ver análisis numérico de tendencias, regresión e IREC"
                              >
                                <Calculator size={11} /> Analítica
                              </button>
                              <button
                                className="btn btn-outline btn-sm"
                                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 6, fontWeight: 600 }}
                                onClick={() => setReportStudent(s)}
                                title="Enviar reporte de desempeño académico"
                              >
                                <Send size={11} /> Reporte
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: '#F1F5F9', borderTop: '2px solid #CBD5E1' }}>
                      <td colSpan={4} style={{ fontWeight: 800, fontSize: 12, color: '#1E3A8A', padding: '10px 14px' }}>
                        RESUMEN DEL GRUPO ({filtered.length} estudiantes mostrados)
                      </td>
                      <td style={{ fontWeight: 800, fontSize: 12, color: '#334155', padding: '10px 12px' }}>
                        {filtered.length > 0 ? Math.round(filtered.reduce((a, s) => a + Number(s.porcentaje_cumplimiento || 0), 0) / filtered.length) : 0}% prom.
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 900, fontSize: 13.5, color: '#1E3A8A', padding: '10px 12px' }}>
                        {(() => {
                          const valid = filtered.filter(s => (s.promedio ?? 0) > 0 || s.estado_academico !== 'Sin notas');
                          return valid.length > 0 ? `${(valid.reduce((a, s) => a + Number(s.promedio || 0), 0) / valid.length).toFixed(1)}/100` : '—';
                        })()}
                      </td>
                      <td colSpan={2} style={{ fontSize: 11.5, color: '#475569', fontWeight: 600, padding: '10px 14px' }}>
                        {filtered.filter(s => s.estado_academico === 'Excelente').length} excelentes · {filtered.filter(s => s.riesgo_academico || s.estado_academico === 'En riesgo').length} en riesgo
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

      {/* Modal: Send report */}
      {reportStudent && (
        <Modal
          open={true}
          onClose={() => setReportStudent(null)}
          title={`Reporte Académico — ${reportStudent.nombre_completo}`}
        >
          <SendReportModal
            student={reportStudent}
            onClose={() => setReportStudent(null)}
          />
        </Modal>
      )}

      {/* Modal: Analítica Numérica del Estudiante */}
      {analisisStudent && (
        <Modal
          open={true}
          onClose={() => setAnalisisStudent(null)}
          title={`📐 Analítica Numérica y Proyección — ${analisisStudent.nombre_completo}`}
        >
          <ModalAnaliticaEstudiante
            student={analisisStudent}
            onClose={() => setAnalisisStudent(null)}
          />
        </Modal>
      )}

      {/* Modal: Gestión y Modificación Directa de Notas */}
      {gradesStudent && (
        <Modal
          open={true}
          onClose={() => setGradesStudent(null)}
          title={`Gestión y Modificación de Notas — ${gradesStudent.nombre_completo}`}
        >
          <StudentGradesEditorModal
            student={gradesStudent}
            materiaActual={materiaActual}
            cursoActual={cursoActual}
            onClose={() => setGradesStudent(null)}
            onSuccess={() => {
              selectCombo(colegioActual?.colegio_id, cursoActual?.curso_id, materiaActual?.materia_id);
              reload();
            }}
          />
        </Modal>
      )}

      {/* Modal: Boletín Trimestral y Control de Versiones */}
      {boletinStudent && (
        <Modal
          open={true}
          onClose={() => setBoletinStudent(null)}
          title={`Boletín Trimestral — ${boletinStudent.nombre_completo}`}
        >
          <BoletinManagerModal
            student={boletinStudent}
            cursoActual={cursoActual}
            onClose={() => setBoletinStudent(null)}
            onUpdated={() => {
              selectCombo(colegioActual?.colegio_id, cursoActual?.curso_id, materiaActual?.materia_id);
              reload();
            }}
          />
        </Modal>
      )}

      {/* Modal: Historial de Auditoría Individual */}
      {auditStudent && (
        <Modal
          open={true}
          onClose={() => setAuditStudent(null)}
          title={`Historial de Auditoría de Calificaciones — ${auditStudent.nombre_completo}`}
        >
          <AuditHistoryModal
            student={auditStudent}
            materiaId={materiaActual?.materia_id}
            onClose={() => setAuditStudent(null)}
          />
        </Modal>
      )}

      {/* Modal: Historial de Auditoría General de la Materia */}
      {showGeneralAudit && (
        <Modal
          open={true}
          onClose={() => setShowGeneralAudit(false)}
          title={`Historial de Auditoría de Calificaciones — ${materiaActual?.materia_nombre || 'Materia'}`}
        >
          <AuditHistoryModal
            materiaId={materiaActual?.materia_id}
            cursoId={cursoActual?.curso_id}
            onClose={() => setShowGeneralAudit(false)}
          />
        </Modal>
      )}
      </div>
    </div>
  );
}

// ============================================================
// MODAL: SEND ACADEMIC REPORT TO STUDENT
// ============================================================
function SendReportModal({ student, onClose }) {
  const [asunto, setAsunto] = useState(`Reporte de Desempeño Académico - ${student.nombre_completo}`);
  const [mensaje, setMensaje] = useState(
    `Estimado/a ${student.nombre_completo},\n\n` +
    `Le informamos su situación académica actual:\n\n` +
    `• Tareas entregadas: ${student.tareas_entregadas} de ${student.tareas_asignadas}\n` +
    `• Tareas pendientes: ${student.tareas_pendientes}\n` +
    `• Porcentaje de cumplimiento: ${student.porcentaje_cumplimiento}%\n` +
    `• Promedio actual: ${student.promedio > 0 ? student.promedio + '/100' : 'Sin calificaciones aún'}\n` +
    `• Estado académico: ${student.estado_academico}\n\n` +
    `${student.riesgo_academico ? '⚠️ ATENCIÓN: El estudiante presenta indicadores de riesgo académico. Se recomienda atención adicional.\n\n' : ''}` +
    `Saludos,\nEquipo Docente EduSmart`
  );
  const [incluirCalif, setIncluirCalif] = useState(true);
  const [incluirProgreso, setIncluirProgreso] = useState(true);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async () => {
    setSending(true);
    setError('');
    try {
      await teacherAPI.sendReport(student.id, {
        email: student.email,
        asunto,
        mensaje,
        incluir_calificaciones: incluirCalif,
        incluir_progreso: incluirProgreso,
      });
      setSent(true);
    } catch (err) {
      setError(err.message || 'Error al enviar el reporte.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div style={{ textAlign: 'center', padding: '28px 16px' }}>
        <div style={{
          width: 56, height: 56, borderRadius: '50%',
          background: 'linear-gradient(135deg, #D1FAE5 0%, #A7F3D0 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 16px', fontSize: 28
        }}>[COMPLETADO]</div>
        <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#065F46', marginBottom: 6 }}>
          Reporte enviado exitosamente!
        </h3>
        <p style={{ color: '#616161', fontSize: '12.5px', marginBottom: 4 }}>
          Se envio el informe de desempeno a:
        </p>
        <p style={{ color: '#5B5FC7', fontWeight: 600, fontSize: '13px' }}>{student.email}</p>
        <button className="btn btn-secondary" style={{ marginTop: 18 }} onClick={onClose}>
          Cerrar
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      {/* Student header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        background: '#F0F4FF', borderRadius: 8, padding: '12px 14px', marginBottom: 18,
        border: '1px solid #C7D2FE'
      }}>
        <div style={{
          width: 40, height: 40, borderRadius: '50%',
          backgroundColor: '#5B5FC7', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, fontSize: '14px', flexShrink: 0
        }}>
          {String(student.nombre_completo || 'ES').slice(0, 2).toUpperCase()}
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#1E3A8A' }}>{student.nombre_completo}</div>
          <div style={{ fontSize: '11.5px', color: '#4B5563' }}>
             {student.email} - {student.matricula}
          </div>
        </div>
        {student.riesgo_academico && (
          <span style={{
            marginLeft: 'auto', background: '#FEF2F2', color: '#B91C1C',
            border: '1px solid #FECACA', borderRadius: 6,
            padding: '3px 8px', fontSize: '11px', fontWeight: 600
          }}>
             Riesgo
          </span>
        )}
      </div>

      {/* Metrics summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 18 }}>
        {[
          { label: 'Promedio', value: student.promedio > 0 ? `${student.promedio}/100` : '-', color: getNoteColor(student.promedio) },
          { label: 'Cumplimiento', value: `${student.porcentaje_cumplimiento}%`, color: student.porcentaje_cumplimiento >= 80 ? '#107C41' : '#CA5010' },
          { label: 'Pendientes', value: student.tareas_pendientes, color: student.tareas_pendientes > 0 ? '#CA5010' : '#616161' },
        ].map((m, i) => (
          <div key={i} style={{
            background: '#FAF9F8', border: '1px solid #EDEBE9',
            borderRadius: 6, padding: '10px', textAlign: 'center'
          }}>
            <div style={{ fontWeight: 700, fontSize: '16px', color: m.color }}>{m.value}</div>
            <div style={{ fontSize: '10.5px', color: '#8A8886', marginTop: 2 }}>{m.label}</div>
          </div>
        ))}
      </div>

      {/* Options */}
      <div style={{ marginBottom: 14, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12.5px', color: '#242424', cursor: 'pointer' }}>
          <input type="checkbox" checked={incluirCalif} onChange={e => setIncluirCalif(e.target.checked)} />
          Incluir calificaciones detalladas
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12.5px', color: '#242424', cursor: 'pointer' }}>
          <input type="checkbox" checked={incluirProgreso} onChange={e => setIncluirProgreso(e.target.checked)} />
          Incluir grafico de progreso
        </label>
      </div>

      {/* Subject */}
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Asunto del correo</label>
        <input
          className="form-control"
          value={asunto}
          onChange={e => setAsunto(e.target.value)}
          placeholder="Asunto..."
        />
      </div>

      {/* Message body */}
      <div className="form-group" style={{ marginBottom: 16 }}>
        <label className="form-label">Mensaje personalizado</label>
        <textarea
          className="form-control"
          rows={8}
          value={mensaje}
          onChange={e => setMensaje(e.target.value)}
          style={{ fontFamily: 'monospace', fontSize: '12px', lineHeight: 1.6 }}
        />
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button className="btn btn-secondary" onClick={onClose} disabled={sending}>
          Cancelar
        </button>
        <button
          className="btn btn-primary"
          onClick={handleSend}
          disabled={sending || !asunto.trim()}
        >
          <Send size={14} /> {sending ? 'Enviando...' : 'Enviar reporte'}
        </button>
      </div>
    </div>
  );
}

// ============================================================
// MODAL: GESTIÓN Y MODIFICACIÓN DIRECTA DE NOTAS DOCENTE
// ============================================================
function StudentGradesEditorModal({ student, materiaActual, cursoActual, onClose, onSuccess }) {
  const [trimestre, setTrimestre] = useState(getCurrentTrimestre);
  const [loading, setLoading] = useState(true);
  const [boletinData, setBoletinData] = useState(null);
  const [editingTarea, setEditingTarea] = useState(null);
  const [nuevaNota, setNuevaNota] = useState('');
  const [motivo, setMotivo] = useState('');
  const [retro, setRetro] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await teacherAPI.boletines({ estudiante_id: student.id, trimestre });
      setBoletinData(res);
    } catch (err) {
      setError(err.message || 'Error al cargar calificaciones del estudiante.');
    } finally {
      setLoading(false);
    }
  }, [student.id, trimestre]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const startEdit = (act) => {
    setEditingTarea(act);
    setNuevaNota(act.nota !== null && act.nota !== undefined ? String(act.nota) : '');
    setMotivo('Corrección y reevaluación docente');
    setRetro(act.retroalimentacion || '');
    setError('');
    setSuccessMsg('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const val = parseFloat(nuevaNota);
    if (isNaN(val) || val < 0 || val > 100) {
      setError('La calificación debe estar entre 0 y 100.');
      return;
    }
    if (!motivo.trim()) {
      setError('Debe registrar obligatoriamente el motivo de la modificación para el historial de auditoría.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await teacherAPI.modificarActividad({
        estudiante_id: student.id,
        tarea_id: editingTarea.id,
        nota: val,
        motivo: motivo.trim(),
        retroalimentacion: retro.trim()
      });
      setSuccessMsg(`✓ Calificación actualizada a ${val}/100. Promedios recalculados.`);
      setEditingTarea(null);
      await loadData();
      onSuccess?.();
    } catch (err) {
      setError(err.message || 'Error al guardar la modificación.');
    } finally {
      setSaving(false);
    }
  };

  const rawMaterias = boletinData?.datos_academicos?.materias;
  const materias = Array.isArray(rawMaterias) ? rawMaterias : [];
  const materiaFiltrada = materiaActual
    ? materias.filter(m => String(m.materia_id) === String(materiaActual.materia_id))
    : materias;
  const listaMaterias = materiaFiltrada.length > 0 ? materiaFiltrada : materias;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Info */}
      <div style={{
        background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8,
        padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: '50%', background: '#1E3A8A', color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13
          }}>
            {String(student.nombre_completo || 'ES').slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#0F172A' }}>{student.nombre_completo}</div>
            <div style={{ fontSize: 11.5, color: '#64748B' }}>
              Matrícula: {student.matricula} · {cursoActual?.curso_nombre}
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Promedio Trimestral</div>
          <div style={{ fontSize: 18, fontWeight: 900, color: '#1E3A8A' }}>
            {boletinData?.promedio_general != null ? `${boletinData.promedio_general}/100` : '-'}
          </div>
        </div>
      </div>

      {/* Trimestre Selector */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid #E2E8F0', paddingBottom: 8, flexWrap: 'wrap' }}>
        {[
          { id: '1', label: '1er Trimestre' },
          { id: '2', label: '2do Trimestre' },
          { id: '3', label: '3er Trimestre' },
          { id: 'all', label: 'Todos / Anual' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTrimestre(t.id)}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12, fontWeight: 700,
              background: trimestre === t.id ? '#1E3A8A' : '#F1F5F9',
              color: trimestre === t.id ? '#FFFFFF' : '#475569',
              border: 'none', cursor: 'pointer'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {successMsg && <Alert type="success" onClose={() => setSuccessMsg('')}>{successMsg}</Alert>}

      {/* Editing Box */}
      {editingTarea && (
        <form onSubmit={handleSave} style={{
          background: '#EFF6FF', border: '1.5px solid #93C5FD', borderRadius: 8,
          padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 800, fontSize: 13, color: '#1E40AF', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Edit size={14} /> Modificando: {editingTarea.titulo}
            </span>
            <button type="button" onClick={() => setEditingTarea(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
              <X size={15} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#1E3A8A', display: 'block', marginBottom: 3 }}>
                Nueva Nota (0-100) *
              </label>
              <input
                className="form-control"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={nuevaNota}
                onChange={e => setNuevaNota(e.target.value)}
                required
                autoFocus
                style={{ height: 34, fontSize: 13, fontWeight: 700 }}
              />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#1E3A8A', display: 'block', marginBottom: 3 }}>
                Motivo de modificación (Auditoría) *
              </label>
              <input
                className="form-control"
                type="text"
                value={motivo}
                onChange={e => setMotivo(e.target.value)}
                placeholder="Ej: Corrección de cálculo, rúbrica reevaluada, revisión de apelación..."
                required
                style={{ height: 34, fontSize: 12.5 }}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: '#1E3A8A', display: 'block', marginBottom: 3 }}>
              Retroalimentación pedagógica al alumno (Opcional)
            </label>
            <input
              className="form-control"
              type="text"
              value={retro}
              onChange={e => setRetro(e.target.value)}
              placeholder="Comentarios u observaciones para el estudiante..."
              style={{ height: 32, fontSize: 12 }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingTarea(null)} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving} style={{ background: '#1E3A8A', fontWeight: 700 }}>
              {saving ? 'Guardando...' : 'Guardar y Recalcular'}
            </button>
          </div>
        </form>
      )}

      {/* List of Subjects & Activities */}
      {loading ? (
        <Loading text="Cargando actividades y notas..." />
      ) : listaMaterias.length === 0 ? (
        <EmptyState icon={BookOpen} title="Sin materias ni actividades" description="No hay actividades asignadas para este trimestre." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '55vh', overflowY: 'auto' }}>
          {listaMaterias.map(mat => (
            <div key={mat.materia_id} style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
              <div style={{
                background: '#F1F5F9', padding: '10px 14px', display: 'flex',
                justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #E2E8F0'
              }}>
                <span style={{ fontWeight: 800, fontSize: 13, color: '#0F172A', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={14} style={{ color: '#1E3A8A' }} /> {mat.materia_nombre}
                </span>
                <span style={{
                  fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 6,
                  background: mat.promedio_materia >= 51 ? '#ECFDF5' : '#FEF2F2',
                  color: mat.promedio_materia >= 51 ? '#065F46' : '#991B1B',
                  border: `1px solid ${mat.promedio_materia >= 51 ? '#A7F3D0' : '#FECACA'}`
                }}>
                  Promedio: {mat.promedio_materia != null ? `${mat.promedio_materia}/100` : '-'}
                </span>
              </div>

              <div style={{ padding: '8px 12px' }}>
                {(!Array.isArray(mat.actividades) || mat.actividades.length === 0) ? (
                  <div style={{ fontSize: 12, color: '#94A3B8', fontStyle: 'italic', padding: 8 }}>
                    Sin actividades evaluadas en este trimestre.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ color: '#64748B', borderBottom: '1px solid #E2E8F0', textAlign: 'left' }}>
                        <th style={{ padding: '6px 8px' }}>Actividad / Tarea</th>
                        <th style={{ padding: '6px 8px', width: 90 }}>Estado</th>
                        <th style={{ padding: '6px 8px', width: 90, textAlign: 'center' }}>Nota (/100)</th>
                        <th style={{ padding: '6px 8px', width: 90, textAlign: 'center' }}>Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(Array.isArray(mat.actividades) ? mat.actividades : []).map(act => (
                        <tr key={act.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '8px' }}>
                            <div style={{ fontWeight: 700, color: '#1E293B' }}>{act.titulo}</div>
                            {act.retroalimentacion && (
                              <div style={{ fontSize: 11, color: '#64748B', marginTop: 2, fontStyle: 'italic' }}>
                                "{act.retroalimentacion}"
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '8px' }}>
                            <span style={{
                              fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
                              background: act.estado === 'CALIFICADO' ? '#ECFDF5' : '#FEF3C7',
                              color: act.estado === 'CALIFICADO' ? '#065F46' : '#92400E'
                            }}>
                              {act.estado}
                            </span>
                          </td>
                          <td style={{ padding: '8px', textAlign: 'center', fontWeight: 800, fontSize: 13 }}>
                            {act.nota != null ? (
                              <span style={{ color: act.nota >= 51 ? '#059669' : '#DC2626' }}>
                                {act.nota}
                              </span>
                            ) : (
                              <span style={{ color: '#94A3B8' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'center' }}>
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => startEdit(act)}
                              style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              title="Modificar o corregir nota de esta actividad"
                            >
                              <Edit size={11} /> {act.nota != null ? 'Corregir' : 'Calificar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #E2E8F0', paddingTop: 12 }}>
        <button className="btn btn-secondary" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

// ============================================================
// MODAL: BOLETÍN TRIMESTRAL Y CONTROL DE VERSIONES
// ============================================================
function BoletinManagerModal({ student, cursoActual, onClose, onUpdated }) {
  const [trimestre, setTrimestre] = useState(getCurrentTrimestre);
  const [loading, setLoading] = useState(true);
  const [boletin, setBoletin] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showCorreccionPrompt, setShowCorreccionPrompt] = useState(false);
  const [motivoCorreccion, setMotivoCorreccion] = useState('');

  const loadBoletin = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await teacherAPI.boletines({ estudiante_id: student.id, trimestre });
      setBoletin(res);
    } catch (err) {
      setError(err.message || 'Error al cargar el boletín.');
    } finally {
      setLoading(false);
    }
  }, [student.id, trimestre]);

  useEffect(() => {
    loadBoletin();
  }, [loadBoletin]);

  const handleAction = async (accion) => {
    if (accion === 'corregir' && !motivoCorreccion.trim()) {
      setError('Debe especificar el motivo de la corrección del boletín entregado.');
      return;
    }
    setActionLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await teacherAPI.gestionarBoletin({
        estudiante_id: student.id,
        trimestre,
        accion,
        motivo: motivoCorreccion.trim()
      });
      setSuccessMsg(res.message || res.mensaje || 'Acción completada exitosamente.');
      setShowCorreccionPrompt(false);
      setMotivoCorreccion('');
      await loadBoletin();
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Error al gestionar el boletín.');
    } finally {
      setActionLoading(false);
    }
  };

  const estadoBadge = (est, ver) => {
    const map = {
      'BORRADOR': { bg: '#FEF3C7', color: '#92400E', label: 'Borrador (No entregado)' },
      'GENERADO': { bg: '#EFF6FF', color: '#1E40AF', label: 'Generado y Verificado' },
      'ENTREGADO': { bg: '#ECFDF5', color: '#065F46', label: 'Entregado Oficialmente' },
      'CORREGIDO': { bg: '#F3E8FF', color: '#6B21A8', label: `Corregido (Versión v${ver || 1})` },
    };
    const s = map[est] || map.BORRADOR;
    return (
      <span style={{
        background: s.bg, color: s.color, padding: '3px 10px', borderRadius: 6,
        fontSize: 11.5, fontWeight: 800, border: `1px solid ${s.color}33`, display: 'inline-flex', alignItems: 'center', gap: 5
      }}>
        <FileCheck size={13} /> {s.label}
      </span>
    );
  };

  const materias = Array.isArray(boletin?.datos_academicos?.materias) ? boletin.datos_academicos.materias : [];
  const versiones = Array.isArray(boletin?.versiones)
    ? boletin.versiones
    : (Array.isArray(boletin?.versiones_anteriores) ? boletin.versiones_anteriores : []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Selector de Trimestre */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid #E2E8F0', paddingBottom: 8 }}>
        {[
          { id: '1', label: '1er Trimestre' },
          { id: '2', label: '2do Trimestre' },
          { id: '3', label: '3er Trimestre' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => { setTrimestre(t.id); setShowCorreccionPrompt(false); }}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12, fontWeight: 700,
              background: trimestre === t.id ? '#1E3A8A' : '#F1F5F9',
              color: trimestre === t.id ? '#FFFFFF' : '#475569',
              border: 'none', cursor: 'pointer'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {successMsg && <Alert type="success" onClose={() => setSuccessMsg('')}>{successMsg}</Alert>}

      {loading ? (
        <Loading text="Cargando estado del boletín..." />
      ) : boletin ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Card Resumen del Boletín */}
          <div style={{
            background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10,
            padding: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ fontWeight: 800, fontSize: 15, color: '#0F172A' }}>
                  Boletín T{trimestre} — Gestión {boletin.gestion}
                </span>
                {estadoBadge(boletin.estado, boletin.version)}
              </div>
              <div style={{ fontSize: 12, color: '#64748B' }}>
                Estudiante: <strong>{student.nombre_completo}</strong> · Versión actual: <strong>v{boletin.version}</strong>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Promedio Oficial</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: boletin.promedio_general >= 51 ? '#059669' : '#DC2626' }}>
                {boletin.promedio_general != null ? `${boletin.promedio_general}/100` : '-'}
              </div>
            </div>
          </div>

          {/* Prompt de Corrección Oficial si ya fue entregado */}
          {showCorreccionPrompt && (
            <div style={{
              background: '#FDF4FF', border: '1.5px solid #E879F9', borderRadius: 8,
              padding: '14px', display: 'flex', flexDirection: 'column', gap: 10
            }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#86198F' }}>
                Emitir Versión Corregida Oficial (Boletín ya Entregado)
              </div>
              <p style={{ fontSize: 12, color: '#701A75', margin: 0 }}>
                El boletín entregado se archivará en el historial de versiones con sello de tiempo. Se emitirá una versión <strong>v{boletin.version + 1}</strong> con las notas actualizadas.
              </p>
              <input
                className="form-control"
                type="text"
                placeholder="Motivo formal de la enmienda (ej: Corrección de nota de Física autorizada por dirección)..."
                value={motivoCorreccion}
                onChange={e => setMotivoCorreccion(e.target.value)}
                style={{ fontSize: 12.5 }}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowCorreccionPrompt(false)}>Cancelar</button>
                <button
                  className="btn btn-sm"
                  style={{ background: '#7E22CE', color: '#fff', fontWeight: 700 }}
                  onClick={() => handleAction('corregir')}
                  disabled={actionLoading || !motivoCorreccion.trim()}
                >
                  {actionLoading ? 'Procesando...' : 'Confirmar Emisión Corregida'}
                </button>
              </div>
            </div>
          )}

          {/* Tabla de Asignaturas y Notas del Boletín */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 8, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: '#F8FAFC', color: '#475569', borderBottom: '2px solid #CBD5E1', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px' }}>Asignatura / Materia</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center', width: 110 }}>Nota (/100)</th>
                  <th style={{ padding: '8px 12px', textAlign: 'center', width: 130 }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {materias.map((m, idx) => (
                  <tr key={m.materia_id || idx} style={{ borderBottom: '1px solid #E2E8F0', background: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 600, color: '#1E293B' }}>{m.materia_nombre}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800, fontSize: 13, color: m.promedio_materia >= 51 ? '#059669' : '#DC2626' }}>
                      {m.promedio_materia != null ? m.promedio_materia : '—'}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
                        background: m.promedio_materia >= 51 ? '#ECFDF5' : '#FEF2F2',
                        color: m.promedio_materia >= 51 ? '#065F46' : '#991B1B'
                      }}>
                        {m.promedio_materia >= 51 ? 'Aprobado' : 'Reprobado / Riesgo'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Historial de Versiones Anteriores si existen */}
          {versiones.length > 0 && (
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '12px' }}>
              <div style={{ fontWeight: 800, fontSize: 12.5, color: '#334155', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <History size={13} /> Historial de Versiones y Enmiendas Anteriores
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {versiones.map(v => (
                  <div key={v.id} style={{
                    fontSize: 11.5, background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: 6,
                    padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6
                  }}>
                    <div>
                      <span style={{ fontWeight: 800, color: '#1E3A8A' }}>Versión v{v.numero_version}</span>
                      <span style={{ color: '#64748B' }}> · Promedio: <strong>{v.promedio_general}</strong></span>
                      <div style={{ color: '#475569', fontStyle: 'italic', marginTop: 2 }}>
                        "{v.motivo_correccion}" — por {v.modificado_por_nombre || 'Docente'}
                      </div>
                    </div>
                    <div style={{ color: '#94A3B8', fontSize: 10.5 }}>
                      {v.fecha_version?.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Barra de Acciones */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 6 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {boletin.estado === 'BORRADOR' && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => handleAction('generar')}
                  disabled={actionLoading}
                  style={{ background: '#1E3A8A', fontWeight: 700 }}
                >
                  <CheckCheck size={13} /> Generar y Validar Boletín
                </button>
              )}
              {boletin.estado === 'GENERADO' && (
                <button
                  className="btn btn-sm"
                  onClick={() => handleAction('entregar')}
                  disabled={actionLoading}
                  style={{ background: '#059669', color: '#fff', fontWeight: 700 }}
                >
                  <Check size={13} /> Marcar como Entregado Oficialmente
                </button>
              )}
              {boletin.estado === 'ENTREGADO' && !showCorreccionPrompt && (
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowCorreccionPrompt(true)}
                  style={{ color: '#7E22CE', borderColor: '#C084FC', background: '#FAF5FF', fontWeight: 700 }}
                >
                  <Edit size={13} /> Emitir Boletín Corregido
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => window.open(`/api/v2/estudiantes/${student.id}/boletin-pdf/?trimestre=${trimestre}`, '_blank')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5' }}
              >
                <FileText size={13} /> Ver PDF Oficial
              </button>
              <button className="btn btn-secondary btn-sm" onClick={onClose}>Cerrar</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ============================================================
// MODAL: HISTORIAL DE AUDITORÍA DE CALIFICACIONES
// ============================================================
function AuditHistoryModal({ student, materiaId, cursoId, tareaId, calificacionId, onClose }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    setLoading(true);
    teacherAPI.historialCalificaciones({
      estudiante_id: student?.id,
      materia_id: materiaId,
      curso_id: cursoId,
      tarea_id: tareaId,
      calificacion_id: calificacionId
    })
      .then(res => setLogs(Array.isArray(res) ? res : []))
      .catch(err => setError(err.message || 'Error al cargar historial de auditoría.'))
      .finally(() => setLoading(false));
  }, [student?.id, materiaId, cursoId, tareaId, calificacionId]);

  const filtered = logs.filter(l =>
    !filterText ||
    l.estudiante_nombre?.toLowerCase().includes(filterText.toLowerCase()) ||
    l.materia_nombre?.toLowerCase().includes(filterText.toLowerCase()) ||
    l.tarea_titulo?.toLowerCase().includes(filterText.toLowerCase()) ||
    l.motivo?.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>
          Registro estricto e inmutable de todas las calificaciones asignadas, corregidas o reevaluadas.
        </p>
        <div style={{ width: 220 }}>
          <input
            className="form-control"
            placeholder="Filtrar auditoría..."
            value={filterText}
            onChange={e => setFilterText(e.target.value)}
            style={{ height: 32, fontSize: 12 }}
          />
        </div>
      </div>

      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Loading text="Cargando bitácora de auditoría..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="Sin registros de auditoría"
          description="Aún no se han registrado modificaciones o calificaciones en este criterio."
        />
      ) : (
        <div style={{ maxHeight: '55vh', overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#F8FAFC', color: '#475569', borderBottom: '2px solid #CBD5E1', textAlign: 'left', position: 'sticky', top: 0, zIndex: 2 }}>
                <th style={{ padding: '8px 10px' }}>Fecha y Hora</th>
                <th style={{ padding: '8px 10px' }}>Estudiante</th>
                <th style={{ padding: '8px 10px' }}>Materia / Actividad</th>
                <th style={{ padding: '8px 10px', textAlign: 'center' }}>Cambio de Nota</th>
                <th style={{ padding: '8px 10px' }}>Motivo</th>
                <th style={{ padding: '8px 10px' }}>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(l => (
                <tr key={l.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '8px 10px', color: '#64748B', whiteSpace: 'nowrap', fontSize: 11 }}>
                    {l.fecha_formateada || l.fecha_cambio?.slice(0, 16).replace('T', ' ') || l.fecha_modificacion?.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0F172A' }}>
                    {l.estudiante_nombre}
                  </td>
                  <td style={{ padding: '8px 10px' }}>
                    <div style={{ fontWeight: 600, color: '#1E40AF' }}>{l.materia_nombre}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>{l.tarea_titulo || 'Actividad general'}</div>
                  </td>
                  <td style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    {l.nota_anterior !== null && l.nota_anterior !== undefined ? (
                      <span style={{ textDecoration: 'line-through', color: '#94A3B8', marginRight: 6, fontSize: 11.5 }}>
                        {l.nota_anterior}
                      </span>
                    ) : (
                      <span style={{ color: '#94A3B8', marginRight: 6, fontSize: 11 }}>[Nueva]</span>
                    )}
                    <span style={{ fontWeight: 800, color: '#059669', fontSize: 13 }}>
                      ➔ {l.nota_nueva}
                    </span>
                  </td>
                  <td style={{ padding: '8px 10px', fontStyle: 'italic', color: '#334155' }}>
                    "{l.motivo}"
                  </td>
                  <td style={{ padding: '8px 10px', color: '#475569', fontSize: 11.5, whiteSpace: 'nowrap' }}>
                    {l.usuario_nombre || l.docente_nombre}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #E2E8F0', paddingTop: 10 }}>
        <button className="btn btn-secondary" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

// ============================================================
// 5. TEACHER STUDENTS VIEW (SEGUIMIENTO ACADEMICO POR MATERIA)
// ============================================================
export function TeacherStudentsView() {
  const {
    colegios, colegioActual, cursoActual, materiaActual,
    selectedMateriaId, selectCombo,
    students, loading
  } = useDocenteEstructura();

  const [reportStudent, setReportStudent] = useState(null);
  const [search, setSearch] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('TODOS'); // TODOS | RIESGO | AL_DIA

  const filtered = students.filter(s => {
    if (estadoFiltro === 'RIESGO' && !s.riesgo_academico) return false;
    if (estadoFiltro === 'AL_DIA' && s.riesgo_academico) return false;
    if (search) {
      const q = search.toLowerCase();
      return s.nombre_completo.toLowerCase().includes(q) || s.matricula.toLowerCase().includes(q);
    }
    return true;
  });

  const enRiesgoCount = students.filter(s => s.riesgo_academico).length;
  const alDiaCount = students.length - enRiesgoCount;

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 64px)', background: '#F8FAFC', flexWrap: 'wrap' }}>
      <TeamsHierarchyLeftRail
        colegios={colegios}
        selectedMateriaId={selectedMateriaId}
        selectCombo={selectCombo}
      />
      <div className="page-container" style={{ flex: 1, minWidth: 320 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', margin: '0 0 4px' }}>
              {materiaActual ? `${materiaActual.materia_nombre} — Seguimiento` : 'Seguimiento Académico'}
            </h2>
            <p style={{ color: '#64748B', fontSize: '12.5px', margin: 0 }}>
              {colegioActual?.colegio_nombre} · {cursoActual?.curso_nombre}
            </p>
          </div>
          <div style={{ position: 'relative', width: 220 }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#8A8886' }} />
            <input
              className="form-control"
              style={{ paddingLeft: 28, height: 34, fontSize: '12.5px' }}
              placeholder="Buscar estudiante..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

      {/* Filtros rápidos de seguimiento */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {[
          { id: 'TODOS', label: `Todos (${students.length})`, color: '#1E3A8A', bg: '#EFF6FF' },
          { id: 'RIESGO', label: `En Riesgo (${enRiesgoCount})`, color: '#B91C1C', bg: '#FEF2F2' },
          { id: 'AL_DIA', label: `Sin Riesgo (${alDiaCount})`, color: '#065F46', bg: '#ECFDF5' },
        ].map(f => {
          const active = estadoFiltro === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setEstadoFiltro(f.id)}
              style={{
                background: active ? f.bg : '#FFFFFF',
                color: active ? f.color : '#64748B',
                border: `1px solid ${active ? f.color : '#E2E8F0'}`,
                borderRadius: 20, padding: '5px 14px', fontSize: 12, fontWeight: active ? 700 : 500,
                cursor: 'pointer'
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Loading text="Cargando expedientes de estudiantes..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="Sin resultados" description="No se encontró ningún estudiante con ese criterio en esta materia." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
          {filtered.map(est => (
            <div key={est.id} className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 0 }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <div style={{
                  width: 40, height: 40, borderRadius: '50%',
                  background: est.riesgo_academico
                    ? 'linear-gradient(135deg, #FEE2E2, #FECACA)'
                    : 'linear-gradient(135deg, #1E3A8A, #3B82F6)',
                  color: est.riesgo_academico ? '#B91C1C' : '#FFFFFF',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: 700, fontSize: '14px', flexShrink: 0
                }}>
                  {est.nombre_completo.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {est.nombre_completo}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>
                    {est.matricula} · {est.materia_nombre || materiaActual?.materia_nombre}
                  </div>
                </div>
                <span className={`badge ${est.estado_academico === 'Aprobado' || est.estado_academico === 'Excelente' ? 'badge-calificada' : est.estado_academico === 'Regular' ? 'badge-pendiente' : 'badge-vencida'}`}>
                  {est.estado_academico}
                </span>
              </div>

              {/* Progress bar */}
              <div style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748B', marginBottom: 4 }}>
                  <span>Entregas en la materia</span>
                  <span style={{ fontWeight: 600 }}>{est.tareas_entregadas}/{est.tareas_asignadas} ({est.porcentaje_cumplimiento}%)</span>
                </div>
                <ProgressBar value={est.porcentaje_cumplimiento} color={est.porcentaje_cumplimiento >= 80 ? 'success' : est.porcentaje_cumplimiento >= 50 ? 'warning' : 'danger'} height={6} />
              </div>

              {/* Average + risk flag */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #F1F5F9', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>Promedio:</span>
                  <span style={{ fontWeight: 700, fontSize: '14px', color: getNoteColor(est.promedio) }}>
                    {est.promedio > 0 ? `${est.promedio}/100` : '—'}
                  </span>
                </div>
                {est.riesgo_academico && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#B91C1C', fontSize: '11px', fontWeight: 600 }}>
                    <AlertTriangle size={12} />
                    Riesgo académico
                  </div>
                )}
              </div>

              {/* Send report button */}
              <button
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', fontSize: '12.5px', background: '#1E3A8A' }}
                onClick={() => setReportStudent(est)}
              >
                <Send size={13} />
                Enviar reporte de desempeño
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Send Report Modal */}
      <Modal
        open={!!reportStudent}
        onClose={() => setReportStudent(null)}
        title={`Reporte Académico — ${reportStudent?.nombre_completo || ''}`}
      >
        {reportStudent && (
          <SendReportModal
            student={reportStudent}
            onClose={() => setReportStudent(null)}
          />
        )}
      </Modal>
      </div>
    </div>
  );
}

// ============================================================
// 6. TEACHER REPORTS VIEW (REPORTES REALES POR COLEGIO/CURSO/MATERIA)
// ============================================================
export function TeacherReportsView() {
  const {
    colegios, cursosDisponibles, materiasDisponibles,
    colegioActual, cursoActual, materiaActual,
    selectedColegioId, selectedCursoId, selectedMateriaId,
    onSelectColegio, onSelectCurso, onSelectMateria,
    students, loading
  } = useDocenteEstructura({ allowAllMaterias: true });

  const stats = useMemo(() => {
    const totalEst = students.length;
    const conNota = students.filter(s => s.promedio > 0);
    const promGen = conNota.length > 0
      ? Math.round((conNota.reduce((acc, s) => acc + s.promedio, 0) / conNota.length) * 10) / 10
      : 0;
    const aprobadosCount = conNota.filter(s => s.promedio >= 51).length;
    const tasaAprobacion = conNota.length > 0 ? Math.round((aprobadosCount / conNota.length) * 100) : 0;

    const conIa = students.filter(s => s.evaluacion_ia_promedio != null);
    const promIa = conIa.length > 0
      ? Math.round((conIa.reduce((acc, s) => acc + Number(s.evaluacion_ia_promedio || 0), 0) / conIa.length) * 10) / 10
      : null;

    const totalEntregas = students.reduce((acc, s) => acc + (s.tareas_entregadas || 0), 0);
    const totalAsignadas = students.reduce((acc, s) => acc + (s.tareas_asignadas || 0), 0);
    const cumplimientoPct = totalAsignadas > 0 ? Math.round((totalEntregas / totalAsignadas) * 100) : 0;
    const enRiesgo = students.filter(s => s.riesgo_academico).length;

    const dp = conNota.filter(s => s.promedio >= 85).length;
    const dOpt = conNota.filter(s => s.promedio >= 69 && s.promedio < 85).length;
    const da = conNota.filter(s => s.promedio >= 51 && s.promedio < 69).length;
    const ed = conNota.filter(s => s.promedio < 51).length;
    const sinNotas = totalEst - conNota.length;

    const distribucion = [
      { label: 'Excelente (85-100)', rango: 'Desarrollo Pleno / Excelente (85 - 100 pts)', cantidad: dp, color: '#10B981' },
      { label: 'Óptimo (69-84)', rango: 'Desarrollo Óptimo / Bueno (69 - 84 pts)', cantidad: dOpt, color: '#2563EB' },
      { label: 'Aceptable (51-68)', rango: 'Desarrollo Aceptable / Regular (51 - 68 pts)', cantidad: da, color: '#F59E0B' },
      { label: 'En Riesgo (0-50)', rango: 'En Desarrollo / Riesgo (0 - 50 pts)', cantidad: ed, color: '#EF4444' },
      { label: 'Sin notas', rango: 'Sin calificaciones registradas', cantidad: sinNotas, color: '#94A3B8' },
    ];

    const materiaComparativa = (materiaActual ? [materiaActual] : materiasDisponibles).map(m => {
      const ests = m.estudiantes || [];
      const notas = ests.map(e => e.promedio).filter(p => p != null && p > 0);
      const notasIa = ests.map(e => e.evaluacion_ia_promedio).filter(p => p != null);
      const promM = notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : 0;
      const promIaM = notasIa.length ? Math.round((notasIa.reduce((a, b) => a + b, 0) / notasIa.length) * 10) / 10 : 0;
      return {
        materia_id: m.materia_id,
        materia_nombre: m.materia_nombre,
        estudiantes: ests.length,
        promM,
        promIaM,
        tieneIa: notasIa.length > 0,
        entregas: ests.reduce((a, e) => a + (e.tareas_entregadas || 0), 0),
        pendientes: ests.reduce((a, e) => a + (e.tareas_pendientes || 0), 0),
        riesgo: ests.filter(e => e.en_riesgo).length,
      };
    });

    return {
      totalEst,
      promGen,
      tasaAprobacion,
      promIa,
      totalEntregas,
      totalAsignadas,
      cumplimientoPct,
      enRiesgo,
      distribucion,
      materiaComparativa,
    };
  }, [students, materiasDisponibles, materiaActual]);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const totalRing = Math.max(stats.totalEst, 1);

  return (
    <div className="page-container">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#0F172A', margin: '0 0 4px' }}>
            Reportes y Estadísticas Académicas
          </h2>
          <p style={{ color: '#64748B', fontSize: '12.5px', margin: 0 }}>
            Indicadores reales, comparativa visual por materia, Evaluaciones IA y distribución por colegio y curso.
          </p>
        </div>

        {cursoActual?.curso_id && (
          <button
            className="btn btn-primary btn-sm"
            onClick={() => window.open(`/api/v2/cursos/${cursoActual.curso_id}/boletin-pdf/`, '_blank')}
            style={{ background: '#059669', display: 'inline-flex', alignItems: 'center', gap: 6, height: 34 }}
          >
            <Download size={14} /> Descargar Cuadro PDF del Curso
          </button>
        )}
      </div>

      <DocenteHierarchySelectorBar
        colegios={colegios}
        cursosDisponibles={cursosDisponibles}
        materiasDisponibles={materiasDisponibles}
        selectedColegioId={selectedColegioId}
        selectedCursoId={selectedCursoId}
        selectedMateriaId={selectedMateriaId}
        onSelectColegio={onSelectColegio}
        onSelectCurso={onSelectCurso}
        onSelectMateria={onSelectMateria}
        allowAllMaterias={true}
      />

      {loading ? (
        <Loading text="Generando estadísticas reales del grupo..." />
      ) : (
        <>
          <div className="stats-grid" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-card-icon blue"><Award size={20} /></div>
              <div className="stat-card-info">
                <div className="stat-card-value">{stats.promGen > 0 ? `${stats.promGen} / 100` : '—'}</div>
                <div className="stat-card-label">Promedio {materiaActual ? materiaActual.materia_nombre : 'del Curso'}</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon green"><CheckCircle size={20} /></div>
              <div className="stat-card-info">
                <div className="stat-card-value">{stats.tasaAprobacion}%</div>
                <div className="stat-card-label">Tasa de Aprobación (≥51)</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon yellow"><InboxIcon size={20} /></div>
              <div className="stat-card-info">
                <div className="stat-card-value">{stats.cumplimientoPct}% <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B' }}>({stats.totalEntregas}/{stats.totalAsignadas})</span></div>
                <div className="stat-card-label">Cumplimiento de Entregas</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-icon" style={{ background: '#EEF2FF', color: '#4F46E5' }}><Sparkles size={20} /></div>
              <div className="stat-card-info">
                <div className="stat-card-value" style={{ color: '#3730A3' }}>{stats.promIa != null ? `${stats.promIa} / 100` : '—'}</div>
                <div className="stat-card-label">Promedio Evaluación IA</div>
              </div>
            </div>
          </div>

          {/* Gráficos SVG Ejecutivos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18, marginBottom: 20 }}>
            {/* Donut SVG: Distribución de Rendimiento */}
            <div className="card">
              <div className="card-header">
                <span className="card-title"><TrendingUp size={16} /> Distribución de Rendimiento</span>
              </div>
              <div className="card-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16 }}>
                <div style={{ position: 'relative', width: 152, height: 152, flexShrink: 0 }}>
                  <svg width="152" height="152" viewBox="0 0 152 152" role="img" aria-label="Gráfico de distribución de rendimiento">
                    <circle cx="76" cy="76" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
                    {(() => {
                      let offset = 0;
                      return stats.distribucion.map((seg, idx) => {
                        const segLen = (seg.cantidad / totalRing) * circumference;
                        if (segLen <= 0) return null;
                        const el = (
                          <circle
                            key={idx}
                            cx="76"
                            cy="76"
                            r={radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="18"
                            strokeDasharray={`${segLen} ${circumference - segLen}`}
                            strokeDashoffset={-offset}
                            transform="rotate(-90 76 76)"
                          />
                        );
                        offset += segLen;
                        return el;
                      });
                    })()}
                  </svg>
                  <div style={{
                    position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', pointerEvents: 'none'
                  }}>
                    <span style={{ fontSize: 22, fontWeight: 900, color: '#0F172A', lineHeight: 1 }}>{stats.tasaAprobacion}%</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B', marginTop: 2 }}>Aprobación</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 165 }}>
                  {stats.distribucion.map((d, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#334155', fontWeight: 600 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }} />
                        {d.label}
                      </span>
                      <span style={{ fontWeight: 800, color: '#0F172A' }}>{d.cantidad}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Barras SVG: Promedio Regular vs Evaluación IA por Materia */}
            <div className="card">
              <div className="card-header" style={{ justifyContent: 'space-between' }}>
                <span className="card-title"><BarChart2 size={16} /> Promedio por Materia vs Evaluación IA</span>
                <div style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 700 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#1E3A8A' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#1E3A8A' }} /> Notas
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#4F46E5' }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#6366F1' }} /> Eval. IA
                  </span>
                </div>
              </div>
              <div className="card-body">
                {stats.materiaComparativa.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: '#94A3B8', fontSize: 12.5 }}>
                    Sin materias para graficar en este curso.
                  </div>
                ) : (
                  <svg viewBox="0 0 420 175" style={{ width: '100%', height: 175 }} role="img" aria-label="Comparativa de promedios por materia">
                    {[0, 25, 51, 75, 100].map((val) => {
                      const y = 138 - (val / 100) * 116;
                      return (
                        <g key={val}>
                          <line
                            x1="32" y1={y} x2="408" y2={y}
                            stroke={val === 51 ? '#EF4444' : '#E2E8F0'}
                            strokeDasharray={val === 51 ? '4 3' : undefined}
                            strokeWidth="1"
                          />
                          <text x="26" y={y + 3} textAnchor="end" fontSize="9.5" fill={val === 51 ? '#DC2626' : '#94A3B8'} fontWeight="700">
                            {val}
                          </text>
                        </g>
                      );
                    })}
                    {stats.materiaComparativa.slice(0, 6).map((m, idx, arr) => {
                      const slotW = 368 / arr.length;
                      const cx = 36 + idx * slotW + slotW / 2;
                      const hReg = (m.promM / 100) * 116;
                      const hIa = (m.promIaM / 100) * 116;
                      const barW = Math.min(22, slotW * 0.28);
                      const shortName = m.materia_nombre.length > 11 ? `${m.materia_nombre.slice(0, 10)}…` : m.materia_nombre;
                      return (
                        <g key={m.materia_id}>
                          <rect x={cx - barW - 2} y={138 - hReg} width={barW} height={Math.max(2, hReg)} rx="3" fill="#1E3A8A" />
                          <text x={cx - barW / 2 - 2} y={134 - hReg} textAnchor="middle" fontSize="9" fontWeight="800" fill="#1E3A8A">
                            {m.promM || '—'}
                          </text>
                          <rect x={cx + 2} y={138 - hIa} width={barW} height={Math.max(2, hIa)} rx="3" fill="#6366F1" />
                          <text x={cx + barW / 2 + 2} y={134 - hIa} textAnchor="middle" fontSize="9" fontWeight="800" fill="#4338CA">
                            {m.tieneIa ? m.promIaM : '—'}
                          </text>
                          <text x={cx} y="156" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">
                            {shortName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>
            </div>
          </div>

          {/* Tabla resumen por materia */}
          {stats.materiaComparativa.length > 0 && (
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-header">
                <span className="card-title"><BookOpen size={16} /> Comparativa por Materias — {cursoActual?.curso_nombre}</span>
              </div>
              <div className="card-body" style={{ overflowX: 'auto' }}>
                <table className="teams-table">
                  <thead>
                    <tr>
                      <th>Materia</th>
                      <th>Estudiantes</th>
                      <th>Promedio</th>
                      <th>Evaluación IA</th>
                      <th>Entregas</th>
                      <th>Pendientes</th>
                      <th>En Riesgo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.materiaComparativa.map(m => (
                      <tr key={m.materia_id}>
                        <td style={{ fontWeight: 700, color: '#0F172A' }}>{m.materia_nombre}</td>
                        <td>{m.estudiantes}</td>
                        <td style={{ fontWeight: 700, color: getNoteColor(m.promM || 0) }}>{m.promM ? `${m.promM}/100` : '—'}</td>
                        <td style={{ fontWeight: 700, color: '#4338CA' }}>{m.tieneIa ? `${m.promIaM}/100` : '—'}</td>
                        <td style={{ color: '#059669', fontWeight: 600 }}>{m.entregas}</td>
                        <td style={{ color: m.pendientes > 0 ? '#D97706' : '#64748B', fontWeight: 600 }}>{m.pendientes}</td>
                        <td style={{ color: m.riesgo > 0 ? '#DC2626' : '#059669', fontWeight: 700 }}>{m.riesgo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <span className="card-title">
                <BarChart2 size={16} /> Desglose por Rango de Calificación — {colegioActual?.colegio_nombre} ({cursoActual?.curso_nombre})
              </span>
            </div>
            <div className="card-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {stats.distribucion.map((d, i) => (
                  <div key={i}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: 4 }}>
                      <span style={{ fontWeight: 600, color: '#0F172A' }}>{d.rango}</span>
                      <span style={{ color: '#64748B', fontWeight: 600 }}>{d.cantidad} registro(s)</span>
                    </div>
                    <div style={{ background: '#E2E8F0', borderRadius: '4px', height: 8, overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, (d.cantidad / Math.max(stats.totalEst, 1)) * 100)}%`,
                        backgroundColor: d.color, height: '100%', borderRadius: '4px', transition: 'width 0.3s ease'
                      }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
