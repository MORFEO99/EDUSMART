import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Users, Download, Search, AlertTriangle,
  Building2, BookOpen, GraduationCap, X, Send,
  CheckCircle2, ShieldAlert, Sparkles,
  Check, SlidersHorizontal, ArrowRight, FileText,
  Clock, MessageSquare, Plus, Edit3, Trash2, History,
  Paperclip, ChevronDown, ChevronUp, RotateCcw, MoreVertical
} from 'lucide-react';
import { commonAPI, automationsAPI, alertasAPI, planillaAPI, teacherAPI } from '../api';
import { Loading, EmptyState, Modal } from '../components';
import SendReportModal from '../components/SendReportModal';
import ContactoTutorModal from '../components/ContactoTutorModal';

function getLocalDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentTrimestreStr() {
  const m = new Date().getMonth() + 1;
  if (m <= 5) return '1';
  if (m <= 8) return '2';
  return '3';
}

// ── Badge de estado académico oficial Bolivia ─────────────────
function estadoBadge(estado) {
  const map = {
    'Excelente': { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0' },
    'Aprobado': { bg: '#EFF6FF', color: '#1E40AF', border: '#BFDBFE' },
    'En riesgo': { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA' },
    'Sin notas': { bg: '#F8FAFC', color: '#475569', border: '#E2E8F0' },
    'CALIFICADO': { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0' },
    'ENTREGADO': { bg: '#EFF6FF', color: '#1E40AF', border: '#BFDBFE' },
    'PENDIENTE': { bg: '#FFFBEB', color: '#92400E', border: '#FDE68A' },
    'ATRASADO': { bg: '#FFF7ED', color: '#9A3412', border: '#FDBA74' },
    'VENCIDA': { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA' },
  };
  const s = map[estado] || map['Sin notas'];
  return (
    <span style={{
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 6, padding: '3px 8px', fontSize: 11, fontWeight: 700,
      display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap'
    }}>
      {estado === 'En riesgo' && <AlertTriangle size={11} color="#DC2626" />}
      {estado === 'Excelente' && <Sparkles size={11} color="#059669" />}
      {estado}
    </span>
  );
}

// ── Exportación CSV compatible con Excel ──────────────────────
function downloadCSV(rows, filename = 'calificaciones_bolivia.csv') {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
  ].join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getCellVisualStyle(cal, statusMark) {
  if (statusMark === 'error') {
    return { bg: '#FEF2F2', border: '#DC2626', textColor: '#991B1B', placeholder: '!' };
  }
  if (statusMark === 'saved') {
    return { bg: '#ECFDF5', border: '#10B981', textColor: '#065F46', placeholder: '—' };
  }
  if (cal?.nota != null) {
    const n = Number(cal.nota);
    if (n >= 90) return { bg: '#F0FDF4', border: '#86EFAC', textColor: '#047857', placeholder: '' };
    if (n >= 51) return { bg: '#EFF6FF', border: '#93C5FD', textColor: '#1D4ED8', placeholder: '' };
    return { bg: '#FEF2F2', border: '#FCA5A5', textColor: '#B91C1C', placeholder: '' };
  }
  if (cal?.estado === 'ENTREGADO' || cal?.estado === 'REENTREGADA' || cal?.estado === 'EN_REVISION') {
    return { bg: '#ECFDF5', border: '#6EE7B7', textColor: '#047857', placeholder: '✓ Pres.' };
  }
  if (cal?.estado === 'ATRASADO') {
    return { bg: '#FFFBEB', border: '#FCD34D', textColor: '#B45309', placeholder: '⏰ Atras.' };
  }
  if (cal?.estado === 'VENCIDA') {
    return { bg: '#FFF1F2', border: '#FDA4AF', textColor: '#BE123C', placeholder: '✗ Faltó' };
  }
  return { bg: '#FFFFFF', border: '#CBD5E1', textColor: '#0F172A', placeholder: '—' };
}

// ── Modal: Crear Nueva Columna / Tarea en la Planilla ─────────
function CreateColumnModal({ materiaActual, cursoActual, defaultTrimestre = null, onClose, onCreated }) {
  const [titulo, setTitulo] = useState('');
  const [trimestre, setTrimestre] = useState(() => defaultTrimestre || getCurrentTrimestreStr());
  const [fechaLimite, setFechaLimite] = useState(getLocalDateStr);
  const [puntajeMaximo, setPuntajeMaximo] = useState('100');
  const [descripcion, setDescripcion] = useState('');
  const [estadoInicial, setEstadoInicial] = useState('vacio'); // 'vacio' | 'presento' | 'calificar'
  const [notaInicial, setNotaInicial] = useState('100');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const presets = [
    'Revisión de Cuaderno',
    'Práctica en Clase',
    'Tarea para la Casa',
    'Exposición / Participación',
    'Evaluación Corta',
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!titulo.trim()) {
      setError('Escribe un nombre para la actividad o tarea.');
      return;
    }
    if (estadoInicial === 'calificar') {
      const n = parseFloat(notaInicial);
      if (isNaN(n) || n < 0 || n > 100) {
        setError('La nota inicial debe estar entre 0 y 100.');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const res = await planillaAPI.crearTarea({
        materia_id: materiaActual.materia_id,
        espacio_id: materiaActual.espacio_id,
        titulo: titulo.trim(),
        trimestre,
        fecha_limite: fechaLimite,
        puntaje_maximo: parseInt(puntajeMaximo, 10) || 100,
        descripcion: descripcion.trim(),
        estado_inicial: estadoInicial,
        nota_inicial: estadoInicial === 'calificar' ? parseFloat(notaInicial) : undefined,
      });
      onCreated(res);
    } catch (err) {
      setError(err.message || 'No se pudo crear la columna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{
        background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8,
        padding: '10px 14px', fontSize: 12.5, color: '#1E3A8A', fontWeight: 600
      }}>
        Nueva columna en <strong>{materiaActual?.materia_nombre}</strong> · {cursoActual?.curso_nombre}
      </div>

      {error && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>
          {error}
        </div>
      )}

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 6 }}>
          Trimestre de registro *
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[
            { id: '1', label: '1er Trimestre' },
            { id: '2', label: '2do Trimestre' },
            { id: '3', label: '3er Trimestre' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTrimestre(t.id)}
              style={{
                padding: '8px 10px', borderRadius: 7, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                background: trimestre === t.id ? '#1E3A8A' : '#F8FAFC',
                color: trimestre === t.id ? '#FFFFFF' : '#475569',
                border: trimestre === t.id ? '1.5px solid #1E3A8A' : '1px solid #CBD5E1',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
          Plantillas rápidas (opcional):
        </label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {presets.map(p => (
            <button
              key={p}
              type="button"
              onClick={() => setTitulo(`${p} (${getLocalDateStr().slice(5).split('-').reverse().join('/')})`)}
              style={{
                padding: '4px 9px', borderRadius: 6, fontSize: 11.5, fontWeight: 600,
                background: '#F1F5F9', border: '1px solid #CBD5E1', color: '#1E293B', cursor: 'pointer'
              }}
            >
              + {p}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
          Título de la Tarea / Actividad *
        </label>
        <input
          className="form-control"
          autoFocus
          placeholder="Ej: Cuaderno Tema 3, Práctica de Vectores, Examen Corto..."
          value={titulo}
          onChange={e => setTitulo(e.target.value)}
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
            Fecha de la actividad
          </label>
          <input
            type="date"
            className="form-control"
            value={fechaLimite}
            onChange={e => setFechaLimite(e.target.value)}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
            Puntaje Máximo
          </label>
          <input
            type="number"
            min="1"
            max="100"
            className="form-control"
            value={puntajeMaximo}
            onChange={e => setPuntajeMaximo(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
          ¿Cómo deseas inicializar las celdas de los estudiantes?
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {[
            { id: 'vacio', label: 'Dejar en blanco (ir marcando ✓ Presentó o notas uno por uno)' },
            { id: 'presento', label: 'Marcar a todos como "Presentó ✓" (luego desmarcar quien faltó)' },
            { id: 'calificar', label: 'Asignar una nota inicial base a toda la fila' },
          ].map(op => (
            <label key={op.id} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px',
              borderRadius: 6, border: estadoInicial === op.id ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
              background: estadoInicial === op.id ? '#EFF6FF' : '#FFFFFF', fontSize: 12.5, cursor: 'pointer'
            }}>
              <input
                type="radio"
                name="estado_inicial"
                checked={estadoInicial === op.id}
                onChange={() => setEstadoInicial(op.id)}
              />
              <span>{op.label}</span>
            </label>
          ))}
        </div>
        {estadoInicial === 'calificar' && (
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>Nota inicial (0-100):</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              className="form-control"
              style={{ width: 100 }}
              value={notaInicial}
              onChange={e => setNotaInicial(e.target.value)}
            />
          </div>
        )}
      </div>

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
          Descripción breve (opcional)
        </label>
        <input
          className="form-control"
          placeholder="Ej: Revisión en aula del práctico resuelto"
          value={descripcion}
          onChange={e => setDescripcion(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Creando columna...' : 'Crear Columna en Planilla'}
        </button>
      </div>
    </form>
  );
}

// ── Modal: Editar / Acciones en Lote / Eliminar Columna ──────
function ColumnActionsModal({ tarea, estudiantes, onClose, onUpdated }) {
  const [titulo, setTitulo] = useState(tarea.titulo || '');
  const [trimestre, setTrimestre] = useState(String(tarea.trimestre || getCurrentTrimestreStr()));
  const [fechaLimite, setFechaLimite] = useState(tarea.fecha_limite || getLocalDateStr());
  const [puntajeMaximo, setPuntajeMaximo] = useState(String(tarea.puntaje_maximo || 100));
  const [batchNota, setBatchNota] = useState('100');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const getCell = (est) => (est.calificaciones || []).find(c => c.tarea_id === tarea.tarea_id);

  const countVacios = estudiantes.filter(e => {
    const c = getCell(e);
    return !c || (c.nota == null && c.estado === 'PENDIENTE');
  }).length;

  const countPresentaronSinNota = estudiantes.filter(e => {
    const c = getCell(e);
    return c && c.nota == null && (c.estado === 'ENTREGADO' || c.estado === 'ATRASADO' || c.estado === 'REENTREGADA');
  }).length;

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!titulo.trim()) {
      setError('El título no puede estar vacío.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await planillaAPI.editarTarea(tarea.tarea_id, {
        titulo: titulo.trim(),
        trimestre,
        fecha_limite: fechaLimite,
        puntaje_maximo: parseInt(puntajeMaximo, 10) || 100,
      });
      onUpdated(res.message || `Columna '${titulo.trim()}' actualizada.`);
    } catch (err) {
      setError(err.message || 'Error al actualizar la columna.');
    } finally {
      setSaving(false);
    }
  };

  const runBatch = async (mode) => {
    let items = [];
    let motivo = '';
    if (mode === 'vacios_presento') {
      items = estudiantes
        .filter(e => {
          const c = getCell(e);
          return !c || (c.nota == null && c.estado === 'PENDIENTE');
        })
        .map(e => ({ estudiante_id: e.estudiante_id, accion: 'presento' }));
      motivo = 'Marcado masivo como Presentó en vacíos';
    } else if (mode === 'vacios_no_presento_cero') {
      items = estudiantes
        .filter(e => {
          const c = getCell(e);
          return !c || (c.nota == null && ['PENDIENTE', 'VENCIDA'].includes(c.estado));
        })
        .map(e => ({ estudiante_id: e.estudiante_id, accion: 'no_presento', nota: 0 }));
      motivo = 'Asignación masiva 0/100 a pendientes / no presentados';
    } else if (mode === 'presentaron_nota') {
      const n = parseFloat(batchNota);
      if (isNaN(n) || n < 0 || n > 100) {
        setError('Ingresa una nota válida entre 0 y 100.');
        return;
      }
      items = estudiantes
        .filter(e => {
          const c = getCell(e);
          return c && c.nota == null && ['ENTREGADO', 'ATRASADO', 'REENTREGADA'].includes(c.estado);
        })
        .map(e => ({ estudiante_id: e.estudiante_id, accion: 'calificar', nota: n }));
      motivo = `Calificación en lote (${n}/100) a quienes presentaron`;
    } else if (mode === 'todos_nota') {
      const n = parseFloat(batchNota);
      if (isNaN(n) || n < 0 || n > 100) {
        setError('Ingresa una nota válida entre 0 y 100.');
        return;
      }
      items = estudiantes
        .filter(e => {
          const c = getCell(e);
          return !c || c.nota == null;
        })
        .map(e => ({ estudiante_id: e.estudiante_id, accion: 'calificar', nota: n }));
      motivo = `Calificación masiva (${n}/100) a celdas sin nota`;
    }

    if (items.length === 0) {
      setError('No hay estudiantes pendientes que cumplan ese criterio en la vista actual.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await planillaAPI.actualizarLote({ tarea_id: tarea.tarea_id, items, motivo });
      onUpdated(res.message || `Se actualizaron ${items.length} celdas.`);
    } catch (err) {
      setError(err.message || 'Error al aplicar cambios en lote.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await planillaAPI.eliminarTarea(tarea.tarea_id);
      onUpdated(res.message || `Columna '${tarea.titulo}' eliminada.`);
    } catch (err) {
      setError(err.message || 'Error al eliminar la columna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* Sección 1: Renombrar / Fecha */}
      <form onSubmit={handleSaveMeta} style={{ background: '#F8FAFC', padding: 14, borderRadius: 8, border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#1E3A8A' }}>Editar datos de la actividad</div>
        <div>
          <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Título</label>
          <input className="form-control" value={titulo} onChange={e => setTitulo(e.target.value)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Trimestre</label>
            <select className="form-control" value={trimestre} onChange={e => setTrimestre(e.target.value)}>
              <option value="1">1er Trimestre</option>
              <option value="2">2do Trimestre</option>
              <option value="3">3er Trimestre</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Fecha</label>
            <input type="date" className="form-control" value={fechaLimite} onChange={e => setFechaLimite(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Puntaje Máx.</label>
            <input type="number" min="1" max="100" className="form-control" value={puntajeMaximo} onChange={e => setPuntajeMaximo(e.target.value)} />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>Guardar Cambios</button>
        </div>
      </form>

      {/* Sección 2: Acciones rápidas en lote (como hoja Excel real) */}
      <div style={{ background: '#FFFFFF', padding: 14, borderRadius: 8, border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0F172A' }}>
          Llenado rápido en lote ({estudiantes.length} estudiantes visibles)
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={saving}
            onClick={() => runBatch('vacios_presento')}
            style={{ background: '#ECFDF5', color: '#065F46', border: '1px solid #6EE7B7', fontWeight: 700 }}
          >
            ✓ Marcar vacíos como "Presentó" ({countVacios})
          </button>

          <button
            type="button"
            className="btn btn-sm"
            disabled={saving}
            onClick={() => runBatch('vacios_no_presento_cero')}
            style={{ background: '#FEF2F2', color: '#991B1B', border: '1px solid #FCA5A5', fontWeight: 700 }}
          >
            ✗ Poner 0 (No presentó) a pendientes ({countVacios})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px dashed #E2E8F0' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>Nota fija:</span>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            className="form-control"
            style={{ width: 82, height: 32, fontSize: 12.5 }}
            value={batchNota}
            onChange={e => setBatchNota(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={saving}
            onClick={() => runBatch('presentaron_nota')}
          >
            Aplicar a quienes Presentaron ({countPresentaronSinNota})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={saving}
            onClick={() => runBatch('todos_nota')}
          >
            Aplicar a todos los sin nota
          </button>
        </div>
      </div>

      {/* Sección 3: Eliminar columna */}
      <div style={{ background: '#FFF1F2', padding: 12, borderRadius: 8, border: '1px solid #FECDD3' }}>
        {!confirmDelete ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#9F1239', fontWeight: 600 }}>¿Necesitas quitar esta columna de la planilla?</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setConfirmDelete(true)}
              style={{ background: '#FFFFFF', color: '#BE123C', border: '1px solid #FDA4AF', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Trash2 size={13} /> Eliminar Columna
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#9F1239', fontWeight: 700 }}>
              Confirmar eliminación: se borrarán todas las notas de "{tarea.titulo}" y se recalcularán promedios.
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(false)}>Cancelar</button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={saving}
                onClick={handleDelete}
                style={{ background: '#DC2626', color: '#FFFFFF', border: 'none', fontWeight: 700 }}
              >
                {saving ? 'Eliminando...' : 'Sí, Eliminar'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Modal: Detalle, Observación e Historial de una Celda ──────
function CellDetailModal({ estudiante, tarea, cal, onClose, onSaved }) {
  const [modo, setModo] = useState(() => {
    if (cal?.nota != null) return 'calificar';
    if (cal?.estado === 'ENTREGADO' || cal?.estado === 'REENTREGADA') return 'presento';
    if (cal?.estado === 'ATRASADO') return 'atrasado';
    if (cal?.estado === 'VENCIDA') return 'no_presento';
    return 'calificar';
  });
  const [nota, setNota] = useState(cal?.nota != null ? String(cal.nota) : '');
  const [retro, setRetro] = useState(cal?.retroalimentacion || '');
  const [motivo, setMotivo] = useState(cal?.nota != null ? 'Corrección en planilla Excel' : 'Registro en planilla Excel');
  const [historial, setHistorial] = useState([]);
  const [loadingHist, setLoadingHist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cal?.calificacion_id) {
      setLoadingHist(true);
      teacherAPI.historialCalificaciones({ calificacion_id: cal.calificacion_id })
        .then(res => setHistorial(Array.isArray(res?.historial) ? res.historial : (Array.isArray(res) ? res : [])))
        .catch(() => setHistorial([]))
        .finally(() => setLoadingHist(false));
    }
  }, [cal?.calificacion_id]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    let accion = modo;
    let notaPayload = null;

    if (modo === 'calificar') {
      const n = parseFloat(nota);
      if (isNaN(n) || n < 0 || n > 100) {
        setError('Ingresa una nota válida entre 0 y 100.');
        return;
      }
      notaPayload = n;
    } else if (modo === 'no_presento_cero') {
      accion = 'no_presento';
      notaPayload = 0;
    }

    setSaving(true);
    try {
      const res = await planillaAPI.actualizarCelda({
        estudiante_id: estudiante.estudiante_id,
        tarea_id: tarea.tarea_id,
        accion,
        nota: notaPayload,
        retroalimentacion: retro,
        motivo: motivo.trim(),
      });
      onSaved(res);
    } catch (err) {
      setError(err.message || 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{
        background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8,
        padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap'
      }}>
        <div>
          <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0F172A' }}>{estudiante.nombre}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>{estudiante.ru} · {tarea.titulo}</div>
        </div>
        {cal?.tiene_archivo ? (
          <span style={{ fontSize: 11, fontWeight: 700, background: '#EFF6FF', color: '#1E40AF', border: '1px solid #BFDBFE', borderRadius: 6, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Paperclip size={11} /> Entregado en plataforma
          </span>
        ) : (
          <span style={{ fontSize: 11, fontWeight: 600, background: '#F1F5F9', color: '#475569', borderRadius: 6, padding: '3px 8px' }}>
            Registro directo docente
          </span>
        )}
      </div>

      {error && (
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>
          {error}
        </div>
      )}

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
          Estado / Acción en la celda:
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 6 }}>
          {[
            { id: 'calificar', label: 'Asignar / Editar Nota', color: '#1E3A8A', bg: '#EFF6FF' },
            { id: 'presento', label: '✓ Presentó (sin nota)', color: '#065F46', bg: '#ECFDF5' },
            { id: 'atrasado', label: '⏰ Entregó con retraso', color: '#B45309', bg: '#FFFBEB' },
            { id: 'no_presento', label: '✗ No presentó (sin nota)', color: '#991B1B', bg: '#FEF2F2' },
            { id: 'no_presento_cero', label: '✗ No presentó (0 pts)', color: '#991B1B', bg: '#FEE2E2' },
            { id: 'limpiar', label: '↺ Dejar Pendiente', color: '#475569', bg: '#F1F5F9' },
          ].map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setModo(opt.id)}
              style={{
                padding: '7px 10px', borderRadius: 7, fontSize: 12, fontWeight: 700, textAlign: 'left', cursor: 'pointer',
                background: modo === opt.id ? opt.bg : '#FFFFFF',
                color: modo === opt.id ? opt.color : '#475569',
                border: modo === opt.id ? `2px solid ${opt.color}` : '1px solid #CBD5E1',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {modo === 'calificar' && (
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
            Calificación (0 a 100 pts)
          </label>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            autoFocus
            className="form-control"
            style={{ fontSize: 16, fontWeight: 800, maxWidth: 160 }}
            value={nota}
            onChange={e => setNota(e.target.value)}
            placeholder="Ej: 85"
          />
        </div>
      )}

      <div>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1E293B', marginBottom: 5 }}>
          Observación / Retroalimentación al estudiante (opcional)
        </label>
        <textarea
          rows={2}
          className="form-control"
          placeholder="Ej: Excelente desarrollo en cuaderno, faltó gráfico en punto 3..."
          value={retro}
          onChange={e => setRetro(e.target.value)}
        />
      </div>

      {cal?.nota != null && (
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 5 }}>
            Motivo del cambio (para auditoría)
          </label>
          <input
            className="form-control"
            value={motivo}
            onChange={e => setMotivo(e.target.value)}
            placeholder="Ej: Revisión en clase / corrección de puntaje"
          />
        </div>
      )}

      {/* Historial de Auditoría */}
      {cal?.calificacion_id && (
        <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: 10 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#4338CA', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
            <History size={13} /> Historial de cambios de esta nota
          </div>
          {loadingHist ? (
            <div style={{ fontSize: 11.5, color: '#64748B' }}>Cargando historial...</div>
          ) : historial.length === 0 ? (
            <div style={{ fontSize: 11.5, color: '#64748B' }}>Sin modificaciones posteriores registradas.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 130, overflowY: 'auto' }}>
              {historial.map((h, i) => (
                <div key={h.id || i} style={{ fontSize: 11.5, color: '#334155', background: '#FFFFFF', padding: '5px 8px', borderRadius: 5, border: '1px solid #E2E8F0' }}>
                  <strong>{h.nota_anterior} → {h.nota_nueva}</strong> · {h.motivo || 'Actualización'} <span style={{ color: '#64748B' }}>({h.fecha_formateada || ''})</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Guardando...' : 'Guardar en Planilla'}
        </button>
      </div>
    </form>
  );
}

export default function ListaExcelDocente({ onNavigate, refreshKey = 0, lastCreatedTask = null, mode = 'planilla' }) {
  const isRosterMode = mode === 'roster';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 3 Selectores jerárquicos separados: Colegio -> Curso -> Materia
  const [selectedColegioId, setSelectedColegioId] = useState(null);
  const [selectedCursoId, setSelectedCursoId] = useState(null);
  const [selectedMateriaId, setSelectedMateriaId] = useState(null);
  const selectionRef = useRef({ col: null, cur: null, mat: null });

  useEffect(() => {
    selectionRef.current = { col: selectedColegioId, cur: selectedCursoId, mat: selectedMateriaId };
  }, [selectedColegioId, selectedCursoId, selectedMateriaId]);

  // Filtros de búsqueda
  const [search, setSearch] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos'); // 'todos' | 'riesgo' | 'aprobado' | 'excelente'
  const [trimestreFiltro, setTrimestreFiltro] = useState('todos'); // 'todos' | '1' | '2' | '3'
  const [showReportPanel, setShowReportPanel] = useState(false);

  // Estado interactivo estilo Excel
  const [draftGrades, setDraftGrades] = useState({});
  const [cellStatus, setCellStatus] = useState({}); // key -> 'saving' | 'saved' | 'error'
  const [actionToast, setActionToast] = useState('');
  const [actionError, setActionError] = useState('');
  const [highlightedTaskId, setHighlightedTaskId] = useState(null);
  const [showCreateColModal, setShowCreateColModal] = useState(false);
  const [columnMenuTarget, setColumnMenuTarget] = useState(null);
  const [cellDetailTarget, setCellDetailTarget] = useState(null); // { estudiante, tarea, cal }
  const [iaDetailTarget, setIaDetailTarget] = useState(null); // { estudiante, evaluacion }
  const inputRefs = useRef({});
  const tableScrollRef = useRef(null);
  const suppressedBlurKeyRef = useRef(null);

  // Modales de reportes
  const [reportStudentTarget, setReportStudentTarget] = useState(null);
  const [reportCourseTarget, setReportCourseTarget] = useState(null);
  const [reportRiskTarget, setReportRiskTarget] = useState(null);
  const [reportSuccessMsg, setReportSuccessMsg] = useState('');

  // Automatizaciones Proactivas
  const [ejecutandoRecordatorios, setEjecutandoRecordatorios] = useState(false);
  const [recordatoriosMsg, setRecordatoriosMsg] = useState('');
  const [reporteSemanalData, setReporteSemanalData] = useState(null);
  const [cargandoSemanal, setCargandoSemanal] = useState(false);

  // Alertas a padres y estudiantes
  const [enviandoAlertas, setEnviandoAlertas] = useState(false);
  const [alertasResultado, setAlertasResultado] = useState(null);
  const [contactoTutorTarget, setContactoTutorTarget] = useState(null); // { estudianteId, nombre }

  const showTempToast = useCallback((msg) => {
    setActionToast(msg);
    setActionError('');
  }, []);

  const focusAndHighlightNewTask = useCallback((tareaId, firstStudentId) => {
    if (!tareaId) return;
    setHighlightedTaskId(tareaId);
    setTimeout(() => {
      setHighlightedTaskId(prev => (prev === tareaId ? null : prev));
    }, 6000);
    setTimeout(() => {
      if (tableScrollRef.current) {
        tableScrollRef.current.scrollLeft = tableScrollRef.current.scrollWidth;
      }
      if (firstStudentId) {
        const el = inputRefs.current[`${firstStudentId}_${tareaId}`];
        if (el) {
          el.focus();
          el.select();
        }
      }
    }, 90);
  }, []);

  const loadData = useCallback((preserveSelection = false, targetEspacioId = null) => {
    setLoading(true);
    setError('');
    return commonAPI.listaExcel()
      .then(res => {
        setData(res);
        setDraftGrades({});
        const cols = res?.colegios || [];
        if (cols.length > 0) {
          if (targetEspacioId != null) {
            for (const c of cols) {
              for (const cu of (c.cursos || [])) {
                const matchMat = (cu.materias || []).find(m => String(m.espacio_id) === String(targetEspacioId));
                if (matchMat) {
                  setSelectedColegioId(c.colegio_id);
                  setSelectedCursoId(cu.curso_id);
                  setSelectedMateriaId(matchMat.materia_id);
                  return res;
                }
              }
            }
          }
          const { col, cur, mat } = selectionRef.current;
          const activeCol = (preserveSelection && col && cols.find(c => c.colegio_id === col)) || cols[0];
          setSelectedColegioId(activeCol.colegio_id);
          const cursos = activeCol.cursos || [];
          if (cursos.length > 0) {
            const activeCur = (preserveSelection && cur && cursos.find(c => c.curso_id === cur)) || cursos[0];
            setSelectedCursoId(activeCur.curso_id);
            const mats = activeCur.materias || [];
            if (mats.length > 0) {
              const activeMat = (preserveSelection && mat && mats.find(m => m.materia_id === mat)) || mats[0];
              setSelectedMateriaId(activeMat.materia_id);
            } else {
              setSelectedMateriaId(null);
            }
          } else {
            setSelectedCursoId(null);
            setSelectedMateriaId(null);
          }
        }
        return res;
      })
      .catch(err => setError(err.message || 'Error al cargar lista de estudiantes'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (refreshKey > 0) {
      setTrimestreFiltro('todos');
      const targetEsp = lastCreatedTask?.espacio_id ?? lastCreatedTask?.espacio ?? null;
      loadData(true, targetEsp).then(res => {
        const newId = lastCreatedTask?.id || lastCreatedTask?.tarea_id;
        if (newId && res?.colegios) {
          let firstEstId = null;
          for (const c of res.colegios) {
            for (const cu of (c.cursos || [])) {
              for (const m of (cu.materias || [])) {
                if ((m.tareas || []).some(t => t.tarea_id === newId)) {
                  firstEstId = m.estudiantes?.[0]?.estudiante_id || null;
                }
              }
            }
          }
          focusAndHighlightNewTask(newId, firstEstId);
        }
        showTempToast(
          lastCreatedTask?.titulo
            ? `✓ Tarea "${lastCreatedTask.titulo}" agregada: columna y celdas creadas automáticamente en la planilla.`
            : '✓ Planilla sincronizada con las nuevas tareas.'
        );
      });
    }
  }, [refreshKey, lastCreatedTask, loadData, focusAndHighlightNewTask, showTempToast]);

  // Objetos seleccionados
  const colegios = useMemo(() => data?.colegios || [], [data]);

  const colegioActual = useMemo(() => {
    if (!colegios.length) return null;
    return colegios.find(c => c.colegio_id === selectedColegioId) || colegios[0];
  }, [colegios, selectedColegioId]);

  const cursosDelColegio = useMemo(() => {
    return colegioActual?.cursos || [];
  }, [colegioActual]);

  const cursoActual = useMemo(() => {
    if (!cursosDelColegio.length) return null;
    return cursosDelColegio.find(c => c.curso_id === selectedCursoId) || cursosDelColegio[0];
  }, [cursosDelColegio, selectedCursoId]);

  const materiasDelCurso = useMemo(() => {
    return cursoActual?.materias || [];
  }, [cursoActual]);

  const materiaActual = useMemo(() => {
    if (!materiasDelCurso.length) return null;
    return materiasDelCurso.find(m => m.materia_id === selectedMateriaId) || materiasDelCurso[0];
  }, [materiasDelCurso, selectedMateriaId]);

  // Manejo de cambio de Colegio
  const handleColegioChange = (e) => {
    const colId = parseInt(e.target.value, 10);
    setSelectedColegioId(colId);
    const col = colegios.find(c => c.colegio_id === colId);
    if (col && col.cursos?.length > 0) {
      const primerCur = col.cursos[0];
      setSelectedCursoId(primerCur.curso_id);
      setSelectedMateriaId(primerCur.materias?.[0]?.materia_id ?? null);
    } else {
      setSelectedCursoId(null);
      setSelectedMateriaId(null);
    }
  };

  // Manejo de cambio de Curso
  const handleCursoChange = (e) => {
    const curId = parseInt(e.target.value, 10);
    setSelectedCursoId(curId);
    const cur = cursosDelColegio.find(c => c.curso_id === curId);
    setSelectedMateriaId(cur?.materias?.[0]?.materia_id ?? null);
  };

  // Manejo de cambio de Materia
  const handleMateriaChange = (e) => {
    setSelectedMateriaId(parseInt(e.target.value, 10));
  };

  // Lista ordenada de tareas (columnas) de la materia actual
  const todasLasTareas = useMemo(() => {
    if (Array.isArray(materiaActual?.tareas) && materiaActual.tareas.length > 0) {
      return materiaActual.tareas;
    }
    const cals = materiaActual?.estudiantes?.[0]?.calificaciones || [];
    return cals.map(c => ({
      tarea_id: c.tarea_id,
      titulo: c.tarea_titulo,
      fecha_limite: '',
      fecha_limite_corta: '',
      puntaje_maximo: 100,
      trimestre: c.trimestre || getCurrentTrimestreStr(),
    }));
  }, [materiaActual]);

  const tareasVisibles = useMemo(() => {
    if (trimestreFiltro === 'todos') return todasLasTareas;
    return todasLasTareas.filter(t => String(t.trimestre || '') === trimestreFiltro);
  }, [todasLasTareas, trimestreFiltro]);

  // Evaluaciones / Retroalimentación IA de la materia actual
  const todasLasEvaluacionesIa = useMemo(() => {
    return Array.isArray(materiaActual?.evaluaciones_ia) ? materiaActual.evaluaciones_ia : [];
  }, [materiaActual]);

  const evalsIaVisibles = useMemo(() => {
    if (trimestreFiltro === 'todos') return todasLasEvaluacionesIa;
    return todasLasEvaluacionesIa.filter(e => String(e.trimestre || '') === trimestreFiltro);
  }, [todasLasEvaluacionesIa, trimestreFiltro]);

  // Estudiantes y Métricas
  const estudiantesMateria = useMemo(() => {
    return materiaActual?.estudiantes || [];
  }, [materiaActual]);

  const estudiantesFiltrados = useMemo(() => {
    return estudiantesMateria.filter(est => {
      const q = search.trim().toLowerCase();
      const matchSearch = !q ||
        String(est.nombre || '').toLowerCase().includes(q) ||
        (est.ru && String(est.ru).toLowerCase().includes(q)) ||
        (est.email && String(est.email).toLowerCase().includes(q));

      const matchEstado = filtroEstado === 'todos' ||
        (filtroEstado === 'riesgo' && est.en_riesgo) ||
        (filtroEstado === 'excelente' && est.estado_academico === 'Excelente') ||
        (filtroEstado === 'aprobado' && (est.estado_academico === 'Aprobado' || est.estado_academico === 'Excelente'));

      return matchSearch && matchEstado;
    });
  }, [estudiantesMateria, search, filtroEstado]);

  // Estadísticas del grupo actual
  const stats = useMemo(() => {
    const total = estudiantesMateria.length;
    if (total === 0) return { total: 0, enRiesgo: [], aprobados: 0, excelentes: 0, promedio: '—', cumplimiento: 0 };

    const enRiesgoList = estudiantesMateria.filter(e => e.en_riesgo);
    const aprobadosList = estudiantesMateria.filter(e => e.estado_academico === 'Aprobado' || e.estado_academico === 'Excelente');
    const excelentesList = estudiantesMateria.filter(e => e.estado_academico === 'Excelente');

    const notasValidas = estudiantesMateria.map(e => e.promedio).filter(n => n != null);
    const prom = notasValidas.length > 0
      ? (notasValidas.reduce((a, b) => a + b, 0) / notasValidas.length).toFixed(1)
      : '—';

    const cumpProm = Math.round(estudiantesMateria.reduce((a, e) => a + (e.porcentaje_cumplimiento || 0), 0) / total);

    return {
      total,
      enRiesgo: enRiesgoList,
      aprobados: aprobadosList.length,
      excelentes: excelentesList.length,
      promedio: prom,
      cumplimiento: cumpProm
    };
  }, [estudiantesMateria]);

  // Actualiza un estudiante en estado local inmediatamente sin perder scroll/filtros
  const patchStudentInState = useCallback((resumenEst) => {
    if (!resumenEst || !colegioActual || !cursoActual || !materiaActual) return;
    const colId = colegioActual.colegio_id;
    const curId = cursoActual.curso_id;
    const matId = materiaActual.materia_id;
    setData(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        colegios: (prev.colegios || []).map(c => c.colegio_id !== colId ? c : {
          ...c,
          cursos: (c.cursos || []).map(cu => cu.curso_id !== curId ? cu : {
            ...cu,
            materias: (cu.materias || []).map(m => m.materia_id !== matId ? m : {
              ...m,
              estudiantes: (m.estudiantes || []).map(est =>
                est.estudiante_id === resumenEst.estudiante_id ? resumenEst : est
              )
            })
          })
        })
      };
    });
  }, [colegioActual, cursoActual, materiaActual]);

  const setTransientCellStatus = useCallback((cellKey, statusVal) => {
    setCellStatus(prev => ({ ...prev, [cellKey]: statusVal }));
    if (statusVal === 'saved' || statusVal === 'error') {
      setTimeout(() => {
        setCellStatus(prev => {
          if (prev[cellKey] !== statusVal) return prev;
          const next = { ...prev };
          delete next[cellKey];
          return next;
        });
      }, 1500);
    }
  }, []);

  const clearDraftKey = useCallback((cellKey) => {
    setDraftGrades(prev => {
      if (!Object.prototype.hasOwnProperty.call(prev, cellKey)) return prev;
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });
  }, []);

  const saveCellAction = useCallback(async ({ est, tareaId, accion, nota = null, motivo = '' }) => {
    const cellKey = `${est.estudiante_id}_${tareaId}`;
    setActionError('');
    setCellStatus(prev => ({ ...prev, [cellKey]: 'saving' }));
    try {
      const res = await planillaAPI.actualizarCelda({
        estudiante_id: est.estudiante_id,
        tarea_id: tareaId,
        accion,
        nota,
        motivo,
      });
      clearDraftKey(cellKey);
      if (res?.resumen_estudiante) {
        patchStudentInState(res.resumen_estudiante);
      }
      setTransientCellStatus(cellKey, 'saved');
    } catch (err) {
      setActionError(err.message || 'No se pudo guardar la celda.');
      setTransientCellStatus(cellKey, 'error');
    }
  }, [clearDraftKey, patchStudentInState, setTransientCellStatus]);

  const commitDraftCell = useCallback(async (est, tarea, cal, rawValue) => {
    const cellKey = `${est.estudiante_id}_${tarea.tarea_id}`;
    const trimmed = String(rawValue ?? '').trim();
    const prevStr = cal?.nota != null ? String(cal.nota) : '';

    if (trimmed === prevStr) {
      clearDraftKey(cellKey);
      return true;
    }

    if (trimmed === '') {
      // Borrar nota escrita -> dejar como estaba o limpiar
      if (cal?.nota != null) {
        await saveCellAction({ est, tareaId: tarea.tarea_id, accion: 'limpiar', motivo: 'Nota borrada en planilla Excel' });
      } else {
        clearDraftKey(cellKey);
      }
      return true;
    }

    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setActionError(`Nota inválida ("${trimmed}") para ${est.nombre}. Debe ser un número entre 0 y 100.`);
      setTransientCellStatus(cellKey, 'error');
      clearDraftKey(cellKey);
      return false;
    }

    await saveCellAction({
      est,
      tareaId: tarea.tarea_id,
      accion: 'calificar',
      nota: num,
      motivo: cal?.nota != null ? 'Edición directa en planilla Excel' : 'Calificación directa en planilla Excel',
    });
    return true;
  }, [clearDraftKey, saveCellAction, setTransientCellStatus]);

  const handleCellKeyDown = (e, est, tarea, cal, rowIdx) => {
    const cellKey = `${est.estudiante_id}_${tarea.tarea_id}`;
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      suppressedBlurKeyRef.current = cellKey;
      const val = Object.prototype.hasOwnProperty.call(draftGrades, cellKey)
        ? draftGrades[cellKey]
        : (cal?.nota != null ? String(cal.nota) : '');
      commitDraftCell(est, tarea, cal, val);
      const nextEst = estudiantesFiltrados[rowIdx + 1];
      if (nextEst) {
        const nextEl = inputRefs.current[`${nextEst.estudiante_id}_${tarea.tarea_id}`];
        if (nextEl) {
          nextEl.focus();
          nextEl.select();
        }
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      suppressedBlurKeyRef.current = cellKey;
      const val = Object.prototype.hasOwnProperty.call(draftGrades, cellKey)
        ? draftGrades[cellKey]
        : (cal?.nota != null ? String(cal.nota) : '');
      commitDraftCell(est, tarea, cal, val);
      const prevEst = estudiantesFiltrados[rowIdx - 1];
      if (prevEst) {
        const prevEl = inputRefs.current[`${prevEst.estudiante_id}_${tarea.tarea_id}`];
        if (prevEl) {
          prevEl.focus();
          prevEl.select();
        }
      }
    } else if (e.key === 'Escape') {
      suppressedBlurKeyRef.current = cellKey;
      clearDraftKey(cellKey);
      e.currentTarget.blur();
    }
  };

  const handleQuickPresentoToggle = (est, tarea, cal) => {
    const yaPresentoSinNota = cal && cal.nota == null && (cal.estado === 'ENTREGADO' || cal.estado === 'REENTREGADA');
    saveCellAction({
      est,
      tareaId: tarea.tarea_id,
      accion: yaPresentoSinNota ? 'limpiar' : 'presento',
      motivo: yaPresentoSinNota ? 'Desmarcado en planilla' : 'Marcado como Presentó en clase',
    });
  };

  const handleQuickNoPresento = (est, tarea, cal) => {
    const yaFalto = cal && cal.nota == null && cal.estado === 'VENCIDA';
    saveCellAction({
      est,
      tareaId: tarea.tarea_id,
      accion: yaFalto ? 'limpiar' : 'no_presento',
      motivo: yaFalto ? 'Desmarcado en planilla' : 'Marcado como No presentó en planilla',
    });
  };

  const handleEjecutarRecordatorios = async () => {
    setEjecutandoRecordatorios(true);
    setRecordatoriosMsg('');
    try {
      const res = await automationsAPI.ejecutarRecordatorios();
      setRecordatoriosMsg(`✓ Proceso completado: se revisaron ${res.tareas_analizadas} tareas, emitiendo ${res.recordatorios_24h_generados} recordatorios T-24h y ${res.recordatorios_urgentes_2h_generados} alertas urgentes T-2h.`);
    } catch (err) {
      setActionError(err.message || 'Error al ejecutar recordatorios automáticos.');
    } finally {
      setEjecutandoRecordatorios(false);
    }
  };

  const handleEnviarAlertasMasivas = async () => {
    setEnviandoAlertas(true);
    setAlertasResultado(null);
    try {
      const payload = {};
      if (cursoActual?.curso_id) payload.curso_id = cursoActual.curso_id;
      const res = await alertasAPI.enviarAlertasRendimiento(payload);
      setAlertasResultado(res);
    } catch (err) {
      setActionError(err.message || 'Error al enviar alertas.');
    } finally {
      setEnviandoAlertas(false);
    }
  };

  const handleCargarReporteSemanal = async () => {
    if (!cursoActual?.curso_id) return;
    setCargandoSemanal(true);
    try {
      const res = await automationsAPI.reporteSemanalCurso(cursoActual.curso_id);
      setReporteSemanalData(res);
    } catch (err) {
      setActionError(err.message || 'Error al generar reporte semanal.');
    } finally {
      setCargandoSemanal(false);
    }
  };

  // Agrupación de cursos por Nivel para el select
  const cursosPrimaria = useMemo(() => {
    return cursosDelColegio.filter(c => {
      const g = (c.grado || '').toLowerCase();
      const n = (c.nivel || '').toLowerCase();
      return g.includes('primaria') || n.includes('primaria');
    });
  }, [cursosDelColegio]);

  const cursosSecundaria = useMemo(() => {
    return cursosDelColegio.filter(c => {
      const g = (c.grado || '').toLowerCase();
      const n = (c.nivel || '').toLowerCase();
      return !g.includes('primaria') && !n.includes('primaria');
    });
  }, [cursosDelColegio]);

  // Exportar Lista Simple CSV (solo datos del directorio de estudiantes)
  const handleExportRosterCSV = () => {
    if (!materiaActual || !cursoActual || !colegioActual) return;
    const rows = estudiantesMateria.map((est, idx) => ({
      '#': idx + 1,
      'Colegio': colegioActual.colegio_nombre,
      'Curso': cursoActual.curso_nombre,
      'Materia': materiaActual.materia_nombre,
      'Estudiante': est.nombre,
      'Código RUDE': est.ru,
      'Email': est.email,
      'Tutor': est.nombre_tutor || '',
      'Parentesco': est.relacion_tutor || '',
      'Teléfono Tutor': est.telefono_tutor || '',
    }));
    const filename = `Lista_Estudiantes_${colegioActual.colegio_nombre}_${cursoActual.curso_nombre}_${materiaActual.materia_nombre}.csv`.replace(/\s+/g, '_');
    downloadCSV(rows, filename);
  };

  // Exportar Excel CSV
  const handleExportCSV = () => {
    if (!materiaActual || !cursoActual || !colegioActual) return;
    const rows = estudiantesMateria.map(est => {
      const base = {
        'Colegio': colegioActual.colegio_nombre,
        'Curso': cursoActual.curso_nombre,
        'Materia': materiaActual.materia_nombre,
        'Estudiante': est.nombre,
        'Código RUDE': est.ru,
        'Email': est.email,
        'Tareas Entregadas': est.tareas_entregadas,
        'Tareas Pendientes': est.tareas_pendientes,
        'Total Tareas': est.total_tareas,
        'Cumplimiento %': est.porcentaje_cumplimiento + '%',
        'Promedio (sobre 100 pts)': est.promedio ?? 'Sin notas',
        'Estado Académico': est.estado_academico,
        'Alerta de Riesgo': est.en_riesgo ? 'SÍ' : 'NO',
      };
      (est.calificaciones || []).forEach(cal => {
        base[`Tarea: ${cal.tarea_titulo}`] = cal.nota != null ? `${cal.nota}/100` : cal.estado;
      });
      (est.evaluaciones_ia || []).forEach(ev => {
        base[`Evaluación IA: ${ev.tema_titulo}`] = ev.nota != null ? `${ev.nota}/100` : 'Pendiente';
      });
      base['Evaluación IA (Promedio)'] = est.evaluacion_ia_promedio != null ? `${est.evaluacion_ia_promedio}/100` : 'Sin rendir';
      return base;
    });
    const filename = `Planilla_${colegioActual.colegio_nombre}_${cursoActual.curso_nombre}_${materiaActual.materia_nombre}.csv`.replace(/\s+/g, '_');
    downloadCSV(rows, filename);
  };

  const savingCount = Object.values(cellStatus).filter(v => v === 'saving').length;

  if (loading && !data) return <Loading text="Cargando planilla de estudiantes y notas..." />;
  if (error) return (
    <div style={{ padding: 40, textAlign: 'center', color: '#B91C1C' }}>
      <AlertTriangle size={36} style={{ margin: '0 auto 12px', display: 'block' }} />
      <p style={{ fontWeight: 600 }}>{error}</p>
      <button className="btn btn-secondary btn-sm" onClick={() => loadData(false)} style={{ marginTop: 12 }}>
        Reintentar
      </button>
    </div>
  );

  if (!colegios.length) {
    return (
      <EmptyState
        icon={Users}
        title="Sin colegios asignados"
        description="No se encontraron colegios con cursos y materias asignadas."
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Banners globales */}
      {(reportSuccessMsg || actionToast) && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 16px', background: '#ECFDF5', border: '1px solid #A7F3D0',
          borderRadius: 8, color: '#065F46', fontSize: 13, fontWeight: 600,
          boxShadow: '0 2px 8px rgba(6,95,70,0.06)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={17} color="#059669" />
            <span>{actionToast || reportSuccessMsg}</span>
          </div>
          <button
            onClick={() => { setReportSuccessMsg(''); setActionToast(''); }}
            style={{ background: 'none', border: 'none', color: '#065F46', cursor: 'pointer', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {actionError && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 16px', background: '#FEF2F2', border: '1px solid #FCA5A5',
          borderRadius: 8, color: '#991B1B', fontSize: 13, fontWeight: 600
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={17} color="#DC2626" />
            <span>{actionError}</span>
          </div>
          <button
            onClick={() => setActionError('')}
            style={{ background: 'none', border: 'none', color: '#991B1B', cursor: 'pointer', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          BARRA DE SELECCIÓN: COLEGIO ➔ CURSO ➔ MATERIA
          ══════════════════════════════════════════════════════════ */}
      <div style={{
        background: '#FFFFFF', padding: '14px 18px', borderRadius: 12,
        border: '1px solid #E2E8F0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
          gap: 10, marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid #F1F5F9'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <SlidersHorizontal size={16} color="#1E3A8A" />
            <span style={{ fontSize: 12, fontWeight: 800, color: '#1E3A8A', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {isRosterMode
                ? 'Lista de Estudiantes · Selecciona Colegio, Curso y Materia'
                : 'Cuaderno Pedagógico Tipo Excel · Selecciona Colegio, Curso y Materia'}
            </span>
          </div>
          {colegioActual && cursoActual && materiaActual && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: '#1E3A8A', background: '#EFF6FF', padding: '2px 8px', borderRadius: 6 }}>
                🏫 {colegioActual.colegio_nombre}
              </span>
              <ArrowRight size={12} color="#94A3B8" />
              <span style={{ fontWeight: 700, color: '#0369A1', background: '#E0F2FE', padding: '2px 8px', borderRadius: 6 }}>
                🎓 {cursoActual.curso_nombre}
              </span>
              <ArrowRight size={12} color="#94A3B8" />
              <span style={{ fontWeight: 700, color: '#3730A3', background: '#EEF2FF', padding: '2px 8px', borderRadius: 6 }}>
                📖 {materiaActual.materia_nombre}
              </span>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#1E3A8A', marginBottom: 4 }}>
              <Building2 size={14} color="#1E3A8A" /> Colegio:
            </label>
            <select
              className="form-control"
              value={selectedColegioId || ''}
              onChange={handleColegioChange}
              style={{ height: 38, fontSize: 13, fontWeight: 600, color: '#0F172A', border: '1.5px solid #BFDBFE', background: '#F8FAFC', borderRadius: 8 }}
            >
              {colegios.map(c => (
                <option key={c.colegio_id} value={c.colegio_id}>
                  🏫 {c.colegio_nombre} ({c.ciudad || 'Bolivia'} - {c.cursos?.length || 0} cursos)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#0369A1', marginBottom: 4 }}>
              <GraduationCap size={14} color="#0284C7" /> Curso:
            </label>
            <select
              className="form-control"
              value={selectedCursoId || ''}
              onChange={handleCursoChange}
              disabled={cursosDelColegio.length === 0}
              style={{ height: 38, fontSize: 13, fontWeight: 600, color: '#0F172A', border: '1.5px solid #BAE6FD', background: '#F8FAFC', borderRadius: 8 }}
            >
              {cursosDelColegio.length === 0 && <option value="">Sin cursos registrados</option>}
              {cursosPrimaria.length > 0 && (
                <optgroup label="🎒 NIVEL PRIMARIO (BOLIVIA)">
                  {cursosPrimaria.map(cur => (
                    <option key={cur.curso_id} value={cur.curso_id}>
                      {cur.curso_nombre} ({cur.materias?.length || 0} materias)
                    </option>
                  ))}
                </optgroup>
              )}
              {cursosSecundaria.length > 0 && (
                <optgroup label="🎓 NIVEL SECUNDARIO (BOLIVIA)">
                  {cursosSecundaria.map(cur => (
                    <option key={cur.curso_id} value={cur.curso_id}>
                      {cur.curso_nombre} ({cur.materias?.length || 0} materias)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#4338CA', marginBottom: 4 }}>
              <BookOpen size={14} color="#4338CA" /> Materia:
            </label>
            <select
              className="form-control"
              value={selectedMateriaId || ''}
              onChange={handleMateriaChange}
              disabled={materiasDelCurso.length === 0}
              style={{ height: 38, fontSize: 13, fontWeight: 600, color: '#0F172A', border: '1.5px solid #C7D2FE', background: '#F8FAFC', borderRadius: 8 }}
            >
              {materiasDelCurso.length === 0 && <option value="">Sin materias en este curso</option>}
              {materiasDelCurso.map(mat => (
                <option key={mat.materia_id} value={mat.materia_id}>
                  📖 {mat.materia_nombre} ({mat.total_estudiantes} estudiantes)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════
          TARJETAS RESUMEN + ACCESO COMPACTO A REPORTES Y ALERTAS
          ══════════════════════════════════════════════════════════ */}
      {!isRosterMode && materiaActual && (
        <div style={{
          background: '#FFFFFF', padding: '14px 18px', borderRadius: 12,
          border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 12,
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <div style={{ background: '#F8FAFC', padding: '8px 12px', borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Total Estudiantes</div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#0F172A' }}>{stats.total}</div>
            </div>

            <div style={{ background: '#ECFDF5', padding: '8px 12px', borderRadius: 8, border: '1px solid #A7F3D0' }}>
              <div style={{ fontSize: 11, color: '#065F46', fontWeight: 600 }}>Aprobados (&ge;51 pts)</div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#047857' }}>
                {stats.aprobados} <span style={{ fontSize: 11.5, fontWeight: 600 }}>({stats.total > 0 ? Math.round((stats.aprobados / stats.total) * 100) : 0}%)</span>
              </div>
            </div>

            <div style={{
              background: stats.enRiesgo.length > 0 ? '#FEF2F2' : '#F8FAFC',
              padding: '8px 12px', borderRadius: 8,
              border: stats.enRiesgo.length > 0 ? '1px solid #FCA5A5' : '1px solid #E2E8F0'
            }}>
              <div style={{ fontSize: 11, color: stats.enRiesgo.length > 0 ? '#B91C1C' : '#64748B', fontWeight: 700 }}>
                ⚠️ En Riesgo (&lt;51 pts)
              </div>
              <div style={{ fontSize: 19, fontWeight: 800, color: stats.enRiesgo.length > 0 ? '#B91C1C' : '#475569' }}>
                {stats.enRiesgo.length}
              </div>
            </div>

            <div style={{ background: '#F8FAFC', padding: '8px 12px', borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Promedio / 100 pts</div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#1E293B' }}>{stats.promedio}</div>
            </div>

            <div style={{ background: '#F8FAFC', padding: '8px 12px', borderRadius: 8, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Cumplimiento Tareas</div>
              <div style={{ fontSize: 19, fontWeight: 800, color: '#6D28D9' }}>{stats.cumplimiento}%</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTop: '1px solid #F1F5F9' }}>
            <button
              type="button"
              onClick={() => setShowReportPanel(prev => !prev)}
              style={{
                background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: 7,
                padding: '6px 12px', fontSize: 12, fontWeight: 700, color: '#1E293B',
                display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer'
              }}
            >
              <Send size={13} color="#1E3A8A" />
              <span>Centro de Reportes, Recordatorios y Alertas ({stats.enRiesgo.length} en riesgo)</span>
              {showReportPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (!cursoActual?.curso_id) return;
                  window.open(`/api/v2/cursos/${cursoActual.curso_id}/boletin-pdf/`, '_blank');
                }}
                style={{
                  background: '#059669', color: '#FFFFFF', padding: '7px 12px', borderRadius: 7,
                  fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5, border: 'none', cursor: 'pointer'
                }}
                title="Descargar cuadro oficial de calificaciones del curso en PDF"
              >
                <FileText size={14} /> Boletín PDF
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportCSV}
                style={{ padding: '7px 12px', borderRadius: 7, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                title="Descargar planilla en formato CSV compatible con Excel"
              >
                <Download size={14} /> Exportar Excel
              </button>
            </div>
          </div>

          {showReportPanel && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 6 }}>
              <button
                className="btn btn-sm"
                onClick={() => {
                  if (stats.enRiesgo.length === 0) {
                    showTempToast('Actualmente no hay estudiantes en riesgo académico en esta materia.');
                    return;
                  }
                  setReportRiskTarget({ curso: cursoActual, atRiskStudents: stats.enRiesgo });
                }}
                style={{
                  background: stats.enRiesgo.length > 0 ? '#DC2626' : '#94A3B8',
                  color: '#FFFFFF', border: 'none', padding: '8px 14px', borderRadius: 7,
                  fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                  cursor: stats.enRiesgo.length > 0 ? 'pointer' : 'not-allowed'
                }}
              >
                <ShieldAlert size={14} /> Mandar Reporte a Riesgo ({stats.enRiesgo.length})
              </button>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => setReportCourseTarget(cursoActual)}
                style={{ background: '#1E3A8A', padding: '8px 14px', borderRadius: 7, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Send size={14} /> Mandar Reporte a Todo el Curso
              </button>

              <button
                className="btn btn-sm"
                onClick={handleEjecutarRecordatorios}
                disabled={ejecutandoRecordatorios}
                style={{ background: '#4F46E5', color: '#FFFFFF', padding: '8px 12px', borderRadius: 7, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', cursor: 'pointer' }}
              >
                <Clock size={14} /> {ejecutandoRecordatorios ? 'Enviando...' : 'Recordatorios T-24h'}
              </button>

              <button
                className="btn btn-sm"
                onClick={handleCargarReporteSemanal}
                disabled={cargandoSemanal}
                style={{ background: '#0D9488', color: '#FFFFFF', padding: '8px 12px', borderRadius: 7, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', cursor: 'pointer' }}
              >
                <MessageSquare size={14} /> {cargandoSemanal ? 'Generando...' : 'Reporte Semanal'}
              </button>

              <button
                className="btn btn-sm"
                onClick={handleEnviarAlertasMasivas}
                disabled={enviandoAlertas}
                style={{ background: enviandoAlertas ? '#6B7280' : '#DC2626', color: '#FFFFFF', padding: '8px 12px', borderRadius: 7, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', cursor: 'pointer' }}
              >
                <AlertTriangle size={14} /> {enviandoAlertas ? 'Enviando alertas...' : 'Alertar Padres & Estudiantes'}
              </button>
            </div>
          )}

          {recordatoriosMsg && (
            <div style={{
              padding: '9px 12px', background: '#EEF2FF', border: '1px solid #C7D2FE',
              borderRadius: 8, color: '#3730A3', fontSize: 12, fontWeight: 600,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <span>{recordatoriosMsg}</span>
              <button onClick={() => setRecordatoriosMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6366F1' }}>
                <X size={14} />
              </button>
            </div>
          )}

          {alertasResultado && (
            <div style={{ padding: '10px 14px', background: '#FFF7ED', border: '1px solid #FED7AA', borderRadius: 8, color: '#92400E', fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>
                    Alertas enviadas: <span style={{ color: '#DC2626' }}>{alertasResultado.alertas_enviadas}</span> estudiante(s) en riesgo
                  </div>
                  {alertasResultado.detalle?.slice(0, 4).map((d, i) => (
                    <div key={i} style={{ marginBottom: 3, fontSize: 11.5 }}>
                      <strong>{d.estudiante}</strong>: {d.motivos?.[0]}
                    </div>
                  ))}
                  {alertasResultado.alertas_enviadas === 0 && (
                    <span style={{ color: '#059669', fontWeight: 700 }}>Todos los estudiantes están al día.</span>
                  )}
                </div>
                <button onClick={() => setAlertasResultado(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B45309' }}>
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          SOLO LISTA DE ESTUDIANTES (DIRECTORIO Y TUTORES)
          ══════════════════════════════════════════════════════════ */}
      {isRosterMode && materiaActual && (
        <div style={{
          background: '#FFFFFF', borderRadius: 12, border: '1px solid #CBD5E1',
          boxShadow: '0 2px 10px rgba(15,23,42,0.05)', overflow: 'hidden'
        }}>
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid #E2E8F0',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 10, background: '#F8FAFC'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{
                background: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE',
                padding: '5px 11px', borderRadius: 8, fontSize: 12.5, fontWeight: 800,
                display: 'inline-flex', alignItems: 'center', gap: 6
              }}>
                <Users size={14} /> {estudiantesMateria.length} {estudiantesMateria.length === 1 ? 'estudiante' : 'estudiantes'}
              </span>

              <div style={{ position: 'relative', width: 250 }}>
                <Search size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
                <input
                  className="form-control"
                  placeholder="Buscar por nombre, RUDE o correo..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ paddingLeft: 29, fontSize: 12, height: 34, borderRadius: 6 }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportRosterCSV}
                style={{ padding: '7px 12px', borderRadius: 7, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                title="Descargar lista oficial de estudiantes en CSV"
              >
                <Download size={14} /> Exportar Lista CSV
              </button>

              {onNavigate && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onNavigate('resultados')}
                  style={{ background: '#1E3A8A', padding: '7px 12px', borderRadius: 7, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <ArrowRight size={14} /> Ir a Resultados y Notas
                </button>
              )}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            {(() => {
              const q = search.trim().toLowerCase();
              const rosterList = estudiantesMateria.filter(est => !q ||
                String(est.nombre || '').toLowerCase().includes(q) ||
                (est.ru && String(est.ru).toLowerCase().includes(q)) ||
                (est.email && String(est.email).toLowerCase().includes(q))
              );

              if (rosterList.length === 0) {
                return (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748B' }}>
                    <Users size={34} style={{ margin: '0 auto 8px', color: '#CBD5E1', display: 'block' }} />
                    <p style={{ fontWeight: 600, fontSize: 14 }}>
                      {estudiantesMateria.length === 0
                        ? 'Aún no hay estudiantes inscritos en este curso.'
                        : 'No se encontraron estudiantes con ese criterio de búsqueda.'}
                    </p>
                    {search && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setSearch('')} style={{ marginTop: 8 }}>
                        Limpiar búsqueda
                      </button>
                    )}
                  </div>
                );
              }

              return (
                <table className="teams-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#F1F5F9', borderBottom: '2px solid #CBD5E1' }}>
                      <th style={{ width: 48, textAlign: 'center', fontSize: 11, color: '#475569', padding: '10px 8px' }}>#</th>
                      <th style={{ minWidth: 230, textAlign: 'left', fontSize: 11, color: '#1E40AF', padding: '10px 12px' }}>Estudiante</th>
                      <th style={{ minWidth: 120, textAlign: 'center', fontSize: 11, color: '#1E40AF', padding: '10px 12px' }}>Código RUDE</th>
                      <th style={{ minWidth: 165, textAlign: 'left', fontSize: 11, color: '#1E40AF', padding: '10px 12px' }}>Curso / Materia</th>
                      <th style={{ minWidth: 210, textAlign: 'left', fontSize: 11, color: '#1E40AF', padding: '10px 12px' }}>Padre / Tutor</th>
                      <th style={{ minWidth: 220, textAlign: 'center', fontSize: 11, color: '#1E40AF', padding: '10px 12px' }}>Contacto / Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rosterList.map((est, rowIdx) => (
                      <tr key={est.estudiante_id} style={{ borderBottom: '1px solid #E2E8F0', background: rowIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                        <td style={{ textAlign: 'center', fontWeight: 700, fontSize: 12, color: '#64748B', padding: '10px 8px' }}>
                          {rowIdx + 1}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{
                              width: 34, height: 34, borderRadius: '50%',
                              background: '#DBEAFE', color: '#1E40AF',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 12.5, fontWeight: 800, flexShrink: 0
                            }}>
                              {(est.nombre || 'E').charAt(0)}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>{est.nombre}</div>
                              <div style={{ fontSize: 11.5, color: '#64748B' }}>{est.email}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', padding: '10px 12px' }}>
                          <span style={{ fontFamily: 'monospace', fontSize: 11.5, background: '#F1F5F9', padding: '3px 8px', borderRadius: 5, color: '#334155', fontWeight: 700 }}>
                            {est.ru || '—'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: 12, color: '#334155' }}>
                          <div style={{ fontWeight: 700, color: '#0369A1' }}>{cursoActual?.curso_nombre}</div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>{materiaActual?.materia_nombre}</div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: 12 }}>
                          {est.nombre_tutor || est.telefono_tutor ? (
                            <div>
                              <div style={{ fontWeight: 700, color: '#0F172A' }}>
                                {est.nombre_tutor || 'Tutor registrado'}
                                {est.relacion_tutor && <span style={{ color: '#64748B', fontWeight: 500 }}> ({est.relacion_tutor})</span>}
                              </div>
                              {est.telefono_tutor && (
                                <div style={{ fontSize: 11, color: '#059669', fontWeight: 600 }}>{est.telefono_tutor}</div>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: 11.5, color: '#94A3B8', fontStyle: 'italic' }}>Sin tutor registrado</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', padding: '10px 12px', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                            {est.whatsapp_url && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ fontSize: 11.5, padding: '4px 9px', color: '#15803D', background: '#DCFCE7', border: '1px solid #86EFAC', fontWeight: 700, borderRadius: 6 }}
                                onClick={() => window.open(est.whatsapp_url, '_blank')}
                                title="Enviar mensaje por WhatsApp al tutor"
                              >
                                WA
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ fontSize: 11.5, padding: '4px 9px', color: '#7C3AED', background: '#F5F3FF', border: '1px solid #DDD6FE', fontWeight: 700, borderRadius: 6 }}
                              onClick={() => setContactoTutorTarget({ estudianteId: est.estudiante_id || est.id, nombre: est.nombre })}
                              title="Registrar o editar datos del tutor"
                            >
                              Tutor
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ fontSize: 11.5, padding: '4px 9px', color: '#1E40AF', background: '#EFF6FF', border: '1px solid #BFDBFE', fontWeight: 700, borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => setReportStudentTarget({
                                id: est.estudiante_id,
                                nombre_completo: est.nombre,
                                nombre: est.nombre,
                                email: est.email,
                                matricula: est.ru,
                                telefono: est.telefono,
                                telefono_tutor: est.telefono_tutor,
                                nombre_tutor: est.nombre_tutor,
                                relacion_tutor: est.relacion_tutor,
                                tareas_entregadas: est.tareas_entregadas,
                                tareas_asignadas: est.total_tareas,
                                tareas_pendientes: est.tareas_pendientes,
                                porcentaje_cumplimiento: est.porcentaje_cumplimiento,
                                promedio: est.promedio || 0,
                                estado_academico: est.estado_academico,
                                riesgo_academico: est.en_riesgo,
                              })}
                              title="Enviar mensaje o comunicado al estudiante"
                            >
                              <Send size={11} /> Mensaje
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          HOJA DE CÁLCULO INTERACTIVA TIPO EXCEL (EN RESULTADOS Y NOTAS)
          ══════════════════════════════════════════════════════════ */}
      {!isRosterMode && materiaActual && (
        <div style={{
          background: '#FFFFFF', borderRadius: 12, border: '1px solid #CBD5E1',
          boxShadow: '0 2px 10px rgba(15,23,42,0.05)', overflow: 'hidden'
        }}>
          {/* Barra Superior de Herramientas Excel */}
          <div style={{
            padding: '12px 16px', borderBottom: '1px solid #CBD5E1',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 10, background: '#F8FAFC'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowCreateColModal(true)}
                style={{
                  background: '#1E3A8A', color: '#FFFFFF', border: 'none',
                  padding: '8px 14px', borderRadius: 7, fontSize: 12.5, fontWeight: 700,
                  display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(30,58,138,0.25)'
                }}
              >
                <Plus size={15} /> Nueva Tarea / Columna
              </button>

              {/* Selector de Trimestre de columnas */}
              <div style={{ display: 'inline-flex', background: '#E2E8F0', padding: 3, borderRadius: 7, gap: 2 }}>
                {[
                  { id: 'todos', label: 'Todos' },
                  { id: '1', label: '1er Trim.' },
                  { id: '2', label: '2do Trim.' },
                  { id: '3', label: '3er Trim.' },
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTrimestreFiltro(t.id)}
                    style={{
                      padding: '4px 9px', borderRadius: 5, fontSize: 11.5, fontWeight: 700, border: 'none', cursor: 'pointer',
                      background: trimestreFiltro === t.id ? '#FFFFFF' : 'transparent',
                      color: trimestreFiltro === t.id ? '#1E3A8A' : '#475569',
                      boxShadow: trimestreFiltro === t.id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div style={{ position: 'relative', width: 220 }}>
                <Search size={14} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
                <input
                  className="form-control"
                  placeholder="Buscar estudiante o RUDE..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ paddingLeft: 29, fontSize: 12, height: 33, borderRadius: 6 }}
                />
              </div>
            </div>

            {/* Filtros de estado académico */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {[
                { id: 'todos', label: 'Todos', count: stats.total, color: '#475569' },
                { id: 'riesgo', label: 'En Riesgo', count: stats.enRiesgo.length, color: '#DC2626' },
                { id: 'aprobado', label: 'Aprobados', count: stats.aprobados, color: '#059669' },
                { id: 'excelente', label: 'Excelentes', count: stats.excelentes, color: '#D97706' },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroEstado(f.id)}
                  style={{
                    padding: '4px 9px', borderRadius: 6,
                    border: filtroEstado === f.id ? `1.5px solid ${f.color}` : '1px solid #CBD5E1',
                    background: filtroEstado === f.id ? '#FFFFFF' : '#F1F5F9',
                    color: filtroEstado === f.id ? f.color : '#475569',
                    fontSize: 11.5, fontWeight: filtroEstado === f.id ? 700 : 500,
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5
                  }}
                >
                  <span>{f.label}</span>
                  <span style={{
                    background: filtroEstado === f.id ? f.color : '#E2E8F0',
                    color: filtroEstado === f.id ? '#FFFFFF' : '#475569',
                    fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 8
                  }}>
                    {f.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Barra explicativa tipo Excel */}
          <div style={{
            padding: '7px 16px', background: '#EFF6FF', borderBottom: '1px solid #BFDBFE',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
            fontSize: 11.5, color: '#1E3A8A'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span><strong>Modo Excel directo:</strong> escribe una nota (0–100) y pulsa <kbd style={kbdStyle}>Enter</kbd> o <kbd style={kbdStyle}>↓</kbd> para bajar al siguiente estudiante.</span>
              <span><kbd style={kbdStyle}>✓</kbd> Presentó · <kbd style={kbdStyle}>✗</kbd> No presentó · <kbd style={kbdStyle}>📝</kbd> Observación e historial</span>
            </div>
            <div style={{ fontWeight: 700, color: savingCount > 0 ? '#D97706' : '#059669' }}>
              {savingCount > 0 ? `Guardando ${savingCount} celda(s)...` : '✓ Sincronizado en línea'}
            </div>
          </div>

          {/* Tabla Excel */}
          <div ref={tableScrollRef} style={{ overflowX: 'auto', maxHeight: '660px', position: 'relative' }}>
            {estudiantesFiltrados.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748B' }}>
                <Search size={32} style={{ margin: '0 auto 8px', color: '#CBD5E1', display: 'block' }} />
                <p style={{ fontWeight: 600, fontSize: 14 }}>No se encontraron estudiantes para este filtro.</p>
                <button className="btn btn-secondary btn-sm" onClick={() => { setSearch(''); setFiltroEstado('todos'); }} style={{ marginTop: 8 }}>
                  Limpiar filtros
                </button>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left', minWidth: 900 }}>
                <thead>
                  <tr style={{ background: '#F1F5F9', position: 'sticky', top: 0, zIndex: 20 }}>
                    <th style={{ ...thStyle, width: 42, minWidth: 42, position: 'sticky', left: 0, zIndex: 25, background: '#E2E8F0' }}>#</th>
                    <th style={{ ...thStyle, textAlign: 'left', minWidth: 210, width: 210, position: 'sticky', left: 42, zIndex: 25, background: '#E2E8F0', boxShadow: '2px 0 4px rgba(15,23,42,0.06)' }}>
                      Estudiante
                    </th>
                    <th style={{ ...thStyle, minWidth: 112 }}>RUDE</th>
                    <th style={{ ...thStyle, minWidth: 68 }} title="Entregadas / Presentadas">Entreg.</th>
                    <th style={{ ...thStyle, minWidth: 68 }} title="Pendientes o No presentadas">Pend.</th>
                    <th style={{ ...thStyle, minWidth: 96 }}>Cumplim.</th>
                    <th style={{ ...thStyle, minWidth: 96, background: '#DBEAFE', color: '#1E3A8A' }}>
                      Promedio
                    </th>
                    <th style={{ ...thStyle, minWidth: 98 }}>Estado</th>

                    {/* Columnas editables de cada tarea */}
                    {tareasVisibles.map((t, idx) => {
                      const isNewCol = highlightedTaskId === t.tarea_id;
                      return (
                        <th
                          key={t.tarea_id}
                          style={{
                            ...thStyle,
                            minWidth: 146,
                            maxWidth: 175,
                            padding: '6px 8px',
                            background: isNewCol ? '#DBEAFE' : '#F8FAFC',
                            boxShadow: isNewCol ? 'inset 0 2px 0 #2563EB' : 'none',
                          }}
                          title={`${t.titulo}${t.fecha_limite_corta ? ` (${t.fecha_limite_corta})` : ''}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#1E40AF', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span>T{idx + 1} {t.fecha_limite_corta ? `· ${t.fecha_limite_corta}` : ''}</span>
                              {t.trimestre && (
                                <span style={{ background: '#E0E7FF', color: '#3730A3', fontSize: 9.5, padding: '1px 4px', borderRadius: 4, fontWeight: 800 }}>
                                  {t.trimestre}T
                                </span>
                              )}
                              {isNewCol && (
                                <span style={{ background: '#2563EB', color: '#FFFFFF', fontSize: 9, padding: '1px 4px', borderRadius: 4 }}>
                                  NUEVA
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => setColumnMenuTarget(t)}
                              title="Editar columna, calificación en lote o eliminar"
                              style={{
                                background: '#E2E8F0', border: 'none', borderRadius: 4, padding: '2px 4px',
                                cursor: 'pointer', color: '#334155', display: 'inline-flex', alignItems: 'center'
                              }}
                            >
                              <MoreVertical size={12} />
                            </button>
                          </div>
                          <div style={{
                            fontSize: 11, fontWeight: 700, color: '#0F172A', textTransform: 'none', letterSpacing: 0,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2, textAlign: 'left'
                          }}>
                            {t.titulo}
                          </div>
                        </th>
                      );
                    })}

                    {tareasVisibles.length === 0 && (
                      <th style={{ ...thStyle, minWidth: 190, background: '#FFFBEB', color: '#92400E' }}>
                        Sin tareas en este filtro
                      </th>
                    )}

                    {/* Columnas individuales de Evaluaciones IA */}
                    {evalsIaVisibles.map((ev, idx) => (
                      <th
                        key={`ia_th_${ev.practica_id}`}
                        style={{
                          ...thStyle,
                          minWidth: 132,
                          maxWidth: 165,
                          padding: '6px 8px',
                          background: '#EEF2FF',
                          color: '#3730A3',
                        }}
                        title={`Evaluación IA: ${ev.titulo}`}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                          <span style={{ fontSize: 10, fontWeight: 800, color: '#4F46E5', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Sparkles size={10} /> IA{idx + 1} {ev.fecha_corta ? `· ${ev.fecha_corta}` : ''}
                          </span>
                          {ev.trimestre && (
                            <span style={{ background: '#DDD6FE', color: '#4C1D95', fontSize: 9.5, padding: '1px 4px', borderRadius: 4, fontWeight: 800 }}>
                              {ev.trimestre}T
                            </span>
                          )}
                        </div>
                        <div style={{
                          fontSize: 11, fontWeight: 700, color: '#312E81', textTransform: 'none', letterSpacing: 0,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2, textAlign: 'left'
                        }}>
                          {ev.tema_titulo}
                        </div>
                      </th>
                    ))}

                    {/* Columna consolidada de Evaluación IA */}
                    <th
                      style={{ ...thStyle, minWidth: 122, background: '#E0E7FF', color: '#312E81' }}
                      title="Promedio automático obtenido por el estudiante en sus evaluaciones/retroalimentaciones con IA"
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Sparkles size={11} color="#4F46E5" /> Evaluación IA
                      </span>
                    </th>

                    <th style={{ ...thStyle, minWidth: 175, background: '#F1F5F9', textAlign: 'center' }}>
                      Acciones / Reporte
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {estudiantesFiltrados.map((est, rowIdx) => {
                    const esRiesgo = est.en_riesgo;
                    const rowBg = esRiesgo ? '#FEF2F2' : (rowIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
                    const notaColor = est.promedio == null ? '#64748B' : (est.promedio >= 90 ? '#059669' : (est.promedio >= 51 ? '#1D4ED8' : '#DC2626'));
                    const calMap = new Map((est.calificaciones || []).map(c => [c.tarea_id, c]));
                    const iaMap = new Map((est.evaluaciones_ia || []).map(ev => [ev.practica_id, ev]));

                    return (
                      <tr key={est.estudiante_id} style={{ background: rowBg }}>
                        {/* # */}
                        <td style={{ ...tdStyle, color: '#64748B', fontWeight: 700, position: 'sticky', left: 0, zIndex: 10, background: rowBg }}>
                          {rowIdx + 1}
                        </td>

                        {/* Estudiante */}
                        <td style={{ ...tdStyle, textAlign: 'left', position: 'sticky', left: 42, zIndex: 10, background: rowBg, boxShadow: '2px 0 4px rgba(15,23,42,0.05)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{
                              width: 28, height: 28, borderRadius: '50%',
                              background: esRiesgo ? '#FCA5A5' : '#DBEAFE',
                              color: esRiesgo ? '#991B1B' : '#1E40AF',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: 11, fontWeight: 800, flexShrink: 0
                            }}>
                              {(est.nombre || 'E').charAt(0)}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: 12.5, color: esRiesgo ? '#991B1B' : '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 160 }} title={est.nombre}>
                                {est.nombre}
                              </div>
                              <div style={{ fontSize: 10.5, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 160 }}>
                                {est.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* RUDE */}
                        <td style={tdStyle}>
                          <span style={{ fontFamily: 'monospace', fontSize: 11, background: '#F1F5F9', padding: '2px 6px', borderRadius: 4, color: '#334155', fontWeight: 600 }}>
                            {est.ru}
                          </span>
                        </td>

                        {/* Entregadas */}
                        <td style={{ ...tdStyle, fontWeight: 800, color: '#059669' }}>{est.tareas_entregadas}</td>

                        {/* Pendientes */}
                        <td style={{ ...tdStyle, fontWeight: 800, color: est.tareas_pendientes > 0 ? '#DC2626' : '#059669' }}>
                          {est.tareas_pendientes}
                        </td>

                        {/* Cumplimiento */}
                        <td style={tdStyle}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                            <div style={{ width: 34, height: 6, background: '#E2E8F0', borderRadius: 3, overflow: 'hidden' }}>
                              <div style={{
                                width: `${est.porcentaje_cumplimiento}%`, height: '100%',
                                background: est.porcentaje_cumplimiento >= 80 ? '#10B981' : (est.porcentaje_cumplimiento >= 50 ? '#3B82F6' : '#EF4444')
                              }} />
                            </div>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>{est.porcentaje_cumplimiento}%</span>
                          </div>
                        </td>

                        {/* Promedio */}
                        <td style={{ ...tdStyle, background: '#EFF6FF' }}>
                          <span style={{ fontSize: 13.5, fontWeight: 900, color: notaColor }}>
                            {est.promedio != null ? est.promedio : '—'}
                          </span>
                        </td>

                        {/* Estado */}
                        <td style={tdStyle}>{estadoBadge(est.estado_academico)}</td>

                        {/* Celdas interactivas tipo Excel por tarea */}
                        {tareasVisibles.map(t => {
                          const cal = calMap.get(t.tarea_id);
                          const cellKey = `${est.estudiante_id}_${t.tarea_id}`;
                          const hasDraft = Object.prototype.hasOwnProperty.call(draftGrades, cellKey);
                          const displayVal = hasDraft ? draftGrades[cellKey] : (cal?.nota != null ? String(cal.nota) : '');
                          const statusMark = cellStatus[cellKey];
                          const vis = getCellVisualStyle(cal, statusMark);
                          const yaPresento = cal && cal.nota == null && (cal.estado === 'ENTREGADO' || cal.estado === 'REENTREGADA');
                          const yaFalto = cal && cal.nota == null && cal.estado === 'VENCIDA';

                          return (
                            <td
                              key={t.tarea_id}
                              style={{
                                ...tdStyle,
                                padding: '4px 5px',
                                background: vis.bg,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                                <input
                                  ref={el => { inputRefs.current[cellKey] = el; }}
                                  type="text"
                                  inputMode="decimal"
                                  aria-label={`Nota ${est.nombre} - ${t.titulo}`}
                                  value={displayVal}
                                  placeholder={vis.placeholder}
                                  onFocus={e => e.target.select()}
                                  onChange={e => {
                                    const nextV = e.target.value;
                                    setDraftGrades(prev => ({ ...prev, [cellKey]: nextV }));
                                  }}
                                  onBlur={e => {
                                    if (suppressedBlurKeyRef.current === cellKey) {
                                      suppressedBlurKeyRef.current = null;
                                      return;
                                    }
                                    if (Object.prototype.hasOwnProperty.call(draftGrades, cellKey)) {
                                      commitDraftCell(est, t, cal, e.target.value);
                                    }
                                  }}
                                  onKeyDown={e => handleCellKeyDown(e, est, t, cal, rowIdx)}
                                  style={{
                                    width: 56,
                                    height: 28,
                                    textAlign: 'center',
                                    fontWeight: 800,
                                    fontSize: 12.5,
                                    color: vis.textColor,
                                    background: '#FFFFFF',
                                    border: `1.5px solid ${hasDraft ? '#2563EB' : vis.border}`,
                                    borderRadius: 5,
                                    outline: 'none',
                                    padding: '0 4px',
                                  }}
                                />

                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => handleQuickPresentoToggle(est, t, cal)}
                                  title={yaPresento ? 'Presentó (clic para quitar marca)' : 'Marcar como Presentó ✓'}
                                  style={{
                                    width: 22, height: 24, borderRadius: 4, border: '1px solid',
                                    borderColor: yaPresento ? '#059669' : '#CBD5E1',
                                    background: yaPresento ? '#059669' : '#FFFFFF',
                                    color: yaPresento ? '#FFFFFF' : '#059669',
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer', fontSize: 11, fontWeight: 800, padding: 0, flexShrink: 0
                                  }}
                                >
                                  ✓
                                </button>

                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => handleQuickNoPresento(est, t, cal)}
                                  title={yaFalto ? 'No presentó (clic para quitar marca)' : 'Marcar como No presentó ✗'}
                                  style={{
                                    width: 22, height: 24, borderRadius: 4, border: '1px solid',
                                    borderColor: yaFalto ? '#DC2626' : '#CBD5E1',
                                    background: yaFalto ? '#DC2626' : '#FFFFFF',
                                    color: yaFalto ? '#FFFFFF' : '#DC2626',
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer', fontSize: 11, fontWeight: 800, padding: 0, flexShrink: 0
                                  }}
                                >
                                  ✗
                                </button>

                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={() => setCellDetailTarget({ estudiante: est, tarea: t, cal })}
                                  title={cal?.retroalimentacion ? `Observación: ${cal.retroalimentacion}` : 'Editar observación, estado e historial'}
                                  style={{
                                    width: 22, height: 24, borderRadius: 4, border: '1px solid',
                                    borderColor: cal?.retroalimentacion ? '#6366F1' : '#CBD5E1',
                                    background: cal?.retroalimentacion ? '#EEF2FF' : '#FFFFFF',
                                    color: cal?.retroalimentacion ? '#4338CA' : '#475569',
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer', padding: 0, flexShrink: 0
                                  }}
                                >
                                  <Edit3 size={11} />
                                </button>
                              </div>
                            </td>
                          );
                        })}

                        {tareasVisibles.length === 0 && (
                          <td style={{ ...tdStyle, fontSize: 11.5, color: '#92400E', background: '#FFFBEB' }}>
                            Crea una columna con "+ Nueva Tarea / Columna"
                          </td>
                        )}

                        {/* Notas individuales de Evaluaciones IA */}
                        {evalsIaVisibles.map(ev => {
                          const evEst = iaMap.get(ev.practica_id);
                          const notaIa = evEst?.nota;
                          return (
                            <td key={`ia_td_${est.estudiante_id}_${ev.practica_id}`} style={{ ...tdStyle, background: '#FAF5FF', padding: '5px 8px' }}>
                              {notaIa != null ? (
                                <button
                                  type="button"
                                  onClick={() => setIaDetailTarget({ estudiante: est, evaluacion: evEst })}
                                  title="Clic para ver detalle y retroalimentación de esta evaluación IA"
                                  style={{
                                    border: `1px solid ${evEst.aprobado ? '#86EFAC' : '#FDE68A'}`,
                                    background: evEst.aprobado ? '#DCFCE7' : '#FEF3C7',
                                    color: evEst.aprobado ? '#166534' : '#92400E',
                                    borderRadius: 6, padding: '3px 8px', cursor: 'pointer',
                                    display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15
                                  }}
                                >
                                  <span style={{ fontWeight: 900, fontSize: 12.5 }}>{notaIa}</span>
                                  {evEst.aciertos && (
                                    <span style={{ fontSize: 9.5, fontWeight: 700, opacity: 0.85 }}>{evEst.aciertos}</span>
                                  )}
                                </button>
                              ) : (
                                <span style={{ fontSize: 11, color: '#94A3B8', fontStyle: 'italic' }}>Pendiente</span>
                              )}
                            </td>
                          );
                        })}

                        {/* Promedio consolidado de Evaluación IA */}
                        <td style={{ ...tdStyle, background: '#EEF2FF' }}>
                          {est.evaluacion_ia_promedio != null ? (
                            <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 }}>
                              <span style={{
                                fontSize: 13.5, fontWeight: 900,
                                color: est.evaluacion_ia_promedio >= 90 ? '#059669' : (est.evaluacion_ia_promedio >= 51 ? '#3730A3' : '#DC2626')
                              }}>
                                {est.evaluacion_ia_promedio}
                              </span>
                              {est.evaluaciones_ia_total > 0 && (
                                <span style={{ fontSize: 9.5, color: '#4338CA', fontWeight: 700 }}>
                                  {est.evaluaciones_ia_completadas}/{est.evaluaciones_ia_total} rend.
                                </span>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: 12.5, color: '#94A3B8', fontWeight: 700 }}>—</span>
                          )}
                        </td>

                        {/* Acciones por estudiante */}
                        <td style={{ ...tdStyle, textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <button
                            className="btn btn-sm"
                            style={{
                              fontSize: 11, padding: '4px 8px',
                              display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 5,
                              borderColor: esRiesgo ? '#FCA5A5' : '#BFDBFE',
                              color: esRiesgo ? '#991B1B' : '#1E40AF',
                              background: esRiesgo ? '#FEE2E2' : '#EFF6FF',
                              fontWeight: 700
                            }}
                            onClick={() => setReportStudentTarget({
                              id: est.estudiante_id,
                              nombre_completo: est.nombre,
                              nombre: est.nombre,
                              email: est.email,
                              matricula: est.ru,
                              telefono: est.telefono,
                              telefono_tutor: est.telefono_tutor,
                              nombre_tutor: est.nombre_tutor,
                              relacion_tutor: est.relacion_tutor,
                              tareas_entregadas: est.tareas_entregadas,
                              tareas_asignadas: est.total_tareas,
                              tareas_pendientes: est.tareas_pendientes,
                              porcentaje_cumplimiento: est.porcentaje_cumplimiento,
                              promedio: est.promedio || 0,
                              estado_academico: est.estado_academico,
                              riesgo_academico: esRiesgo
                            })}
                            title={esRiesgo ? 'Enviar notificación de alerta y recuperación' : 'Enviar reporte de calificaciones'}
                          >
                            {esRiesgo ? <AlertTriangle size={11} color="#DC2626" /> : <Send size={11} />}
                            <span>{esRiesgo ? 'Riesgo' : 'Reporte'}</span>
                          </button>

                          {est.whatsapp_url && (
                            <button
                              className="btn btn-sm"
                              style={{
                                fontSize: 11, padding: '4px 7px', color: '#15803D',
                                background: '#DCFCE7', border: '1px solid #86EFAC',
                                display: 'inline-flex', alignItems: 'center', marginLeft: 4, fontWeight: 700, borderRadius: 5
                              }}
                              onClick={() => window.open(est.whatsapp_url, '_blank')}
                              title="Enviar mensaje por WhatsApp al padre o tutor"
                            >
                              WA
                            </button>
                          )}

                          {(est.estudiante_id || est.id) && (
                            <button
                              className="btn btn-sm"
                              style={{
                                fontSize: 11, padding: '4px 7px', color: '#7C3AED',
                                background: '#F5F3FF', border: '1px solid #DDD6FE',
                                display: 'inline-flex', alignItems: 'center', marginLeft: 4, fontWeight: 700, borderRadius: 5
                              }}
                              onClick={() => setContactoTutorTarget({ estudianteId: est.estudiante_id || est.id, nombre: est.nombre })}
                              title="Editar contacto de tutor/padre"
                            >
                              Tutor
                            </button>
                          )}

                          <button
                            className="btn btn-sm"
                            style={{
                              fontSize: 11, padding: '4px 7px', color: '#0284C7',
                              background: '#F0F9FF', border: '1px solid #BAE6FD',
                              display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 4, borderRadius: 5
                            }}
                            onClick={() => {
                              const stId = est.estudiante_id || est.id;
                              if (stId) window.open(`/api/v2/estudiantes/${stId}/boletin-pdf/`, '_blank');
                            }}
                            title="Descargar boletín individual en PDF"
                          >
                            <FileText size={11} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Fila de Totales y Promedios por Columna */}
                <tfoot>
                  <tr style={{ background: '#EFF6FF', borderTop: '2px solid #93C5FD' }}>
                    <td style={{ ...tdStyle, position: 'sticky', left: 0, zIndex: 10, background: '#DBEAFE' }}></td>
                    <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 800, color: '#1E3A8A', fontSize: 11.5, position: 'sticky', left: 42, zIndex: 10, background: '#DBEAFE', boxShadow: '2px 0 4px rgba(15,23,42,0.06)' }}>
                      PROMEDIO DEL CURSO
                    </td>
                    <td style={tdStyle}></td>
                    <td style={{ ...tdStyle, fontWeight: 800, color: '#059669' }}>
                      {Math.round(estudiantesFiltrados.reduce((a, e) => a + e.tareas_entregadas, 0) / estudiantesFiltrados.length || 0)}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 800, color: '#DC2626' }}>
                      {Math.round(estudiantesFiltrados.reduce((a, e) => a + e.tareas_pendientes, 0) / estudiantesFiltrados.length || 0)}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 800 }}>
                      {Math.round(estudiantesFiltrados.reduce((a, e) => a + e.porcentaje_cumplimiento, 0) / estudiantesFiltrados.length || 0)}%
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 900, fontSize: 14, color: '#1E3A8A', background: '#DBEAFE' }}>
                      {(() => {
                        const proms = estudiantesFiltrados.filter(e => e.promedio != null).map(e => e.promedio);
                        return proms.length > 0 ? (proms.reduce((a, b) => a + b, 0) / proms.length).toFixed(1) : '—';
                      })()}
                    </td>
                    <td style={tdStyle}>
                      <span style={{ fontSize: 11, color: '#64748B', fontWeight: 700 }}>
                        {estudiantesFiltrados.filter(e => e.en_riesgo).length} riesgo
                      </span>
                    </td>
                    {tareasVisibles.map(t => {
                      const notas = estudiantesFiltrados
                        .map(e => (e.calificaciones || []).find(c => c.tarea_id === t.tarea_id)?.nota)
                        .filter(n => n != null);
                      const prom = notas.length > 0 ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : '—';
                      return (
                        <td key={t.tarea_id} style={{ ...tdStyle, fontWeight: 800, color: '#1E3A8A' }}>
                          {prom} <span style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>({notas.length})</span>
                        </td>
                      );
                    })}
                    {tareasVisibles.length === 0 && <td style={tdStyle}></td>}
                    {evalsIaVisibles.map(ev => {
                      const notasIa = estudiantesFiltrados
                        .map(e => (e.evaluaciones_ia || []).find(x => x.practica_id === ev.practica_id)?.nota)
                        .filter(n => n != null);
                      const promIa = notasIa.length > 0 ? (notasIa.reduce((a, b) => a + b, 0) / notasIa.length).toFixed(1) : '—';
                      return (
                        <td key={`ia_ft_${ev.practica_id}`} style={{ ...tdStyle, fontWeight: 800, color: '#3730A3', background: '#EEF2FF' }}>
                          {promIa} <span style={{ fontSize: 10, color: '#64748B', fontWeight: 600 }}>({notasIa.length})</span>
                        </td>
                      );
                    })}
                    <td style={{ ...tdStyle, fontWeight: 900, fontSize: 13.5, color: '#312E81', background: '#E0E7FF' }}>
                      {(() => {
                        const promsIa = estudiantesFiltrados.filter(e => e.evaluacion_ia_promedio != null).map(e => e.evaluacion_ia_promedio);
                        return promsIa.length > 0 ? (promsIa.reduce((a, b) => a + b, 0) / promsIa.length).toFixed(1) : '—';
                      })()}
                    </td>
                    <td style={tdStyle}></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          MODALES DE LA PLANILLA EXCEL
          ══════════════════════════════════════════════════════════ */}
      {showCreateColModal && materiaActual && (
        <Modal
          open={true}
          onClose={() => setShowCreateColModal(false)}
          title="Nueva Columna / Tarea en Planilla"
        >
          <CreateColumnModal
            materiaActual={materiaActual}
            cursoActual={cursoActual}
            defaultTrimestre={trimestreFiltro !== 'todos' ? trimestreFiltro : getCurrentTrimestreStr()}
            onClose={() => setShowCreateColModal(false)}
            onCreated={async (res) => {
              setShowCreateColModal(false);
              if (res?.tarea?.trimestre && trimestreFiltro !== 'todos' && String(res.tarea.trimestre) !== trimestreFiltro) {
                setTrimestreFiltro('todos');
              }
              await loadData(true);
              const newTaskId = res?.tarea?.tarea_id;
              const firstEstId = estudiantesFiltrados[0]?.estudiante_id || estudiantesMateria[0]?.estudiante_id || null;
              focusAndHighlightNewTask(newTaskId, firstEstId);
              showTempToast(
                res?.tarea?.titulo
                  ? `✓ Columna "${res.tarea.titulo}" y sus celdas por estudiante fueron creadas automáticamente.`
                  : (res?.message || 'Columna agregada a la planilla.')
              );
            }}
          />
        </Modal>
      )}

      {columnMenuTarget && (
        <Modal
          open={true}
          onClose={() => setColumnMenuTarget(null)}
          title={`Configurar Columna — ${columnMenuTarget.titulo}`}
        >
          <ColumnActionsModal
            tarea={columnMenuTarget}
            estudiantes={estudiantesFiltrados}
            onClose={() => setColumnMenuTarget(null)}
            onUpdated={async (msg) => {
              setColumnMenuTarget(null);
              await loadData(true);
              showTempToast(msg);
            }}
          />
        </Modal>
      )}

      {cellDetailTarget && (
        <Modal
          open={true}
          onClose={() => setCellDetailTarget(null)}
          title={`Registro de Celda — ${cellDetailTarget.estudiante.nombre}`}
        >
          <CellDetailModal
            estudiante={cellDetailTarget.estudiante}
            tarea={cellDetailTarget.tarea}
            cal={cellDetailTarget.cal}
            onClose={() => setCellDetailTarget(null)}
            onSaved={(res) => {
              setCellDetailTarget(null);
              if (res?.resumen_estudiante) {
                patchStudentInState(res.resumen_estudiante);
              }
              showTempToast('Registro de celda actualizado en planilla.');
            }}
          />
        </Modal>
      )}

      {/* ══════════════════════════════════════════════════════════
          MODALES DE ENVÍO DE REPORTES Y TUTORES
          ══════════════════════════════════════════════════════════ */}
      {reportStudentTarget && (
        <Modal
          open={true}
          onClose={() => setReportStudentTarget(null)}
          title={`📊 Reporte Académico — ${reportStudentTarget.nombre_completo}`}
        >
          <SendReportModal
            student={reportStudentTarget}
            course={cursoActual}
            onClose={() => setReportStudentTarget(null)}
            onSent={() => {
              setReportStudentTarget(null);
              setReportSuccessMsg(`Reporte académico emitido y notificado a ${reportStudentTarget.nombre_completo}.`);
            }}
          />
        </Modal>
      )}

      {reportCourseTarget && (
        <Modal
          open={true}
          onClose={() => setReportCourseTarget(null)}
          title={`📢 Reporte General del Curso — ${reportCourseTarget.curso_nombre}`}
        >
          <SendReportModal
            course={{ id: reportCourseTarget.curso_id, grado: reportCourseTarget.grado, paralelo: reportCourseTarget.paralelo }}
            onClose={() => setReportCourseTarget(null)}
            onSent={() => {
              setReportCourseTarget(null);
              setReportSuccessMsg(`Reporte general emitido a todos los estudiantes de ${reportCourseTarget.curso_nombre}.`);
            }}
          />
        </Modal>
      )}

      {reportRiskTarget && (
        <Modal
          open={true}
          onClose={() => setReportRiskTarget(null)}
          title={`🚨 Notificación de Riesgo Académico — ${reportRiskTarget.curso.curso_nombre}`}
        >
          <SendReportModal
            course={{ id: reportRiskTarget.curso.curso_id, grado: reportRiskTarget.curso.grado, paralelo: reportRiskTarget.curso.paralelo }}
            isRiskOnly={true}
            atRiskStudents={reportRiskTarget.atRiskStudents}
            onClose={() => setReportRiskTarget(null)}
            onSent={() => {
              setReportRiskTarget(null);
              setReportSuccessMsg(`Alerta pedagógica y plan de refuerzo enviado a los ${reportRiskTarget.atRiskStudents.length} estudiantes en riesgo de ${reportRiskTarget.curso.curso_nombre}.`);
            }}
          />
        </Modal>
      )}

      {reporteSemanalData && (
        <Modal
          open={true}
          onClose={() => setReporteSemanalData(null)}
          title={`📊 Reporte Semanal Oficial — ${reporteSemanalData.curso?.nombre}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: 8, padding: '10px 14px' }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#0F766E' }}>
                Período: {reporteSemanalData.periodo?.inicio} al {reporteSemanalData.periodo?.fin}
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: 12, color: '#134E4A', flexWrap: 'wrap' }}>
                <span>👥 <strong>{reporteSemanalData.estadisticas?.total_estudiantes}</strong> Estudiantes</span>
                <span>📋 <strong>{reporteSemanalData.estadisticas?.tareas_semana}</strong> Tareas en la semana</span>
                <span>📥 <strong>{reporteSemanalData.estadisticas?.entregas_semana}</strong> Entregas recibidas</span>
                <span>⚠️ <strong>{reporteSemanalData.estadisticas?.estudiantes_atencion_count}</strong> En alerta preventiva</span>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                Mensaje Consolidado para Padres de Familia / Grupo Escolar:
              </label>
              <textarea
                readOnly
                rows={8}
                value={reporteSemanalData.resumen_texto}
                style={{ width: '100%', padding: '10px', borderRadius: 6, border: '1px solid #CBD5E1', fontSize: 12, lineHeight: 1.5, background: '#F8FAFC', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(reporteSemanalData.resumen_texto);
                  showTempToast('¡Mensaje semanal copiado al portapapeles!');
                }}
              >
                📋 Copiar Texto
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReporteSemanalData(null)}>
                  Cerrar
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => window.open(reporteSemanalData.whatsapp_url, '_blank')}
                  style={{ background: '#16A34A', color: '#FFFFFF', fontWeight: 700, padding: '7px 14px', borderRadius: 6, border: 'none', cursor: 'pointer' }}
                >
                  💬 Enviar por WhatsApp
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {contactoTutorTarget && (
        <ContactoTutorModal
          estudianteId={contactoTutorTarget.estudianteId}
          nombreEstudiante={contactoTutorTarget.nombre}
          onClose={() => setContactoTutorTarget(null)}
        />
      )}

      {iaDetailTarget && (
        <Modal
          open={true}
          onClose={() => setIaDetailTarget(null)}
          title={`Evaluación IA — ${iaDetailTarget.estudiante?.nombre}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: 8, padding: '10px 14px' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#312E81', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="#4F46E5" /> {iaDetailTarget.evaluacion?.titulo || iaDetailTarget.evaluacion?.tema_titulo}
              </div>
              <div style={{ fontSize: 11.5, color: '#4338CA', marginTop: 4 }}>
                Tema: <strong>{iaDetailTarget.evaluacion?.tema_titulo}</strong>
                {iaDetailTarget.evaluacion?.fecha ? ` · Último intento: ${iaDetailTarget.evaluacion.fecha}` : ''}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B' }}>MEJOR NOTA IA</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: iaDetailTarget.evaluacion?.aprobado ? '#059669' : '#B45309' }}>
                  {iaDetailTarget.evaluacion?.nota}/100
                </div>
              </div>
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B' }}>ACIERTOS</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#1E3A8A' }}>
                  {iaDetailTarget.evaluacion?.aciertos || '—'}
                </div>
              </div>
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748B' }}>INTENTOS</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#334155' }}>
                  {iaDetailTarget.evaluacion?.total_intentos || 1}
                </div>
              </div>
            </div>

            {iaDetailTarget.evaluacion?.retroalimentacion_ia && (
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                  Retroalimentación generada por la IA:
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>
                  {iaDetailTarget.evaluacion.retroalimentacion_ia}
                </p>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setIaDetailTarget(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
}

const thStyle = {
  padding: '10px 10px',
  textAlign: 'center',
  fontWeight: 800,
  fontSize: 11,
  color: '#1E40AF',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  whiteSpace: 'nowrap',
  borderRight: '1px solid #CBD5E1',
  borderBottom: '2px solid #94A3B8',
};

const tdStyle = {
  padding: '6px 9px',
  textAlign: 'center',
  verticalAlign: 'middle',
  borderRight: '1px solid #E2E8F0',
  borderBottom: '1px solid #E2E8F0',
  fontSize: 12.5,
};

const kbdStyle = {
  background: '#FFFFFF',
  border: '1px solid #93C5FD',
  borderRadius: 4,
  padding: '1px 5px',
  fontSize: 10.5,
  fontWeight: 700,
  color: '#1E3A8A',
};
