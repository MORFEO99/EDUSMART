// EditCalificacion.jsx
// Página dedicada a editar una calificación existente.
// Se accede mediante una ruta como /docente/calificacion/:id (el enrutado se define fuera de este archivo).

import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Modal, Alert, Loading } from "../components";
import { RefreshCw, Award, History } from "lucide-react";
import { teacherAPI } from "../api";
import HistorialCalificacionesModal from "../components/HistorialCalificacionesModal";

export default function EditCalificacion() {
  const { id } = useParams(); // calificacionId
  const navigate = useNavigate();

  const [calificacion, setCalificacion] = useState(null);
  const [nota, setNota] = useState("");
  const [retro, setRetro] = useState("");
  const [motivo, setMotivo] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showHist, setShowHist] = useState(false);

  // Cargar datos de la calificación al montar
  useEffect(() => {
    if (!id) return;
    setLoading(true);
    // Obtener datos de la calificación
    teacherAPI
      .historialCalificaciones({ calificacion_id: id }) // sólo para validar permiso; el endpoint devuelve historial
      .then(() => fetch(`/api/calificaciones/${id}/`))
      .then((res) => res.json())
      .then((c) => {
        setCalificacion(c);
        setNota(c.nota != null ? c.nota : "");
        setRetro(c.retroalimentacion || "");
        setMotivo(c.motivo || "");
      })
      .catch((e) => setError(e.message || "Error al cargar la calificación"))
      .finally(() => setLoading(false));
  }, [id]);

  const handleSave = async (e) => {
    e.preventDefault();
    const val = parseFloat(nota);
    if (isNaN(val) || val < 0 || val > 100) {
      setError("La nota debe ser un número entre 0 y 100.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await teacherAPI.editarCalificacion(id, {
        nota: val,
        retroalimentacion: retro,
        motivo: motivo.trim() || "Actualización de calificación",
      });
      navigate(-1); // volver a la lista anterior
    } catch (err) {
      setError(err.message || "Error al guardar la calificación.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Loading text="Cargando calificación..." />;
  }

  if (error) {
    return <Alert type="error" onClose={() => setError("")}>{error}</Alert>;
  }

  return (
    <Modal open={true} onClose={() => navigate(-1)} title="Modificar Calificación">
      <form onSubmit={handleSave}>
        {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
        <div className="form-group">
          <label className="form-label" style={{ fontWeight: 700 }}>Calificación (0‑100)</label>
          <input
            className="form-control"
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            required
          />
        </div>
        <div className="form-group" style={{ marginTop: 12 }}>
          <label className="form-label" style={{ fontWeight: 700 }}>Motivo / observación</label>
          <input
            className="form-control"
            type="text"
            placeholder="Ej: Corrección de cálculo, nueva rúbrica…"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            required
          />
        </div>
        <div className="form-group" style={{ marginTop: 12 }}>
          <label className="form-label" style={{ fontWeight: 700 }}>Retroalimentación</label>
          <textarea
            className="form-control"
            rows={3}
            placeholder="Comentarios formativos para el estudiante"
            value={retro}
            onChange={(e) => setRetro(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
          <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving} style={{ background: "#1E3A8A", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Award size={14} />{saving ? " Guardando..." : " Guardar cambios"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setShowHist(true)} style={{ background: "#64748B", color: "#FFF" }}>
            <History size={14} /> Historial
          </button>
        </div>
      </form>
      {showHist && (
        <HistorialCalificacionesModal calificacionId={id} onClose={() => setShowHist(false)} />
      )}
    </Modal>
  );
}
