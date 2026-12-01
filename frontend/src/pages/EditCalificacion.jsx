import React, { useState } from "react";
import { Modal, Alert } from "../components";
import { Award, History } from "lucide-react";
import { teacherAPI } from "../api";
import HistorialCalificacionesModal from "../components/HistorialCalificacionesModal";

export default function EditCalificacion({ calificacionId, initialNota = "", initialRetro = "", onClose, onSaved }) {
  const [nota, setNota] = useState(initialNota !== null && initialNota !== undefined ? String(initialNota) : "");
  const [retro, setRetro] = useState(initialRetro || "");
  const [motivo, setMotivo] = useState("Corrección y reevaluación docente");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showHist, setShowHist] = useState(false);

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
      const res = await teacherAPI.editarCalificacion(calificacionId, {
        nota: val,
        retroalimentacion: retro,
        motivo: motivo.trim() || "Actualización de calificación",
      });
      onSaved?.(res);
      onClose?.();
    } catch (err) {
      setError(err.message || "Error al guardar la calificación.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={true} onClose={onClose} title="Evaluación y Retroalimentación Pedagógica">
      <form onSubmit={handleSave}>
        {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
        <div className="form-group">
          <label className="form-label" style={{ fontWeight: 700 }}>Calificación (0-100)</label>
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
            maxLength={500}
            placeholder="Ej: Corrección de cálculo, nueva rúbrica..."
            value={motivo}
            onChange={(e) => setMotivo(e.target.value.slice(0, 500))}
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
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setShowHist(true)} style={{ background: "#64748B", color: "#FFF" }}>
            <History size={14} /> Historial
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving} style={{ background: "#1E3A8A", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Award size={14} />{saving ? " Guardando..." : " Guardar modificación"}
          </button>
        </div>
      </form>
      {showHist && (
        <HistorialCalificacionesModal calificacionId={calificacionId} onClose={() => setShowHist(false)} />
      )}
    </Modal>
  );
}
