// HistorialCalificacionesModal.jsx
// Modal that displays audit trail for grade changes

import React, { useState, useEffect } from 'react';
import { Modal, Alert, Loading } from '../components';
import { RefreshCw } from 'lucide-react';
import { teacherAPI } from '../api';

export default function HistorialCalificacionesModal({ calificacionId, onClose }) {
  const [historial, setHistorial] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!calificacionId) return;
    setLoading(true);
    teacherAPI
      .historialCalificaciones({ calificacion_id: calificacionId })
      .then((data) => {
        setHistorial(data?.historial || []);
      })
      .catch((e) => setError(e.message || 'Error al cargar historial'))
      .finally(() => setLoading(false));
  }, [calificacionId]);

  return (
    <Modal open={true} onClose={onClose} title="Historial de Cambios de Calificación">
      {loading && <Loading text="Cargando historial..." />}
      {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}
      {!loading && !error && (
        <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
          {historial.length === 0 ? (
            <p style={{ textAlign: 'center', color: '#64748B' }}>No hay cambios registrados.</p>
          ) : (
            <table className="table" style={{ fontSize: 12, margin: 0 }}>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Docente</th>
                  <th>Anterior</th>
                  <th>Nuevo</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((h, idx) => (
                  <tr key={idx}>
                    <td>{h.fecha || h.fecha_hora}</td>
                    <td>{h.docente_nombre || h.docente}</td>
                    <td>{h.nota_anterior != null ? `${h.nota_anterior}/100` : '-'}</td>
                    <td>{h.nota_nueva != null ? `${h.nota_nueva}/100` : '-'}</td>
                    <td>{h.motivo || h.observacion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <button className="btn btn-primary" onClick={onClose}>
          <RefreshCw size={12} style={{ marginRight: 4 }} /> Cerrar
        </button>
      </div>
    </Modal>
  );
}
