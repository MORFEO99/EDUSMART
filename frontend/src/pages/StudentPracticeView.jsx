import { useState, useEffect } from 'react';
import {
  Sparkles, BookOpen, Target, CheckCircle, Clock, Star, Gift,
  AlertCircle, RefreshCw, ChevronRight, Award, Play, Filter, Check
} from 'lucide-react';
import { aiPracticeAPI } from '../api';
import ExamSimulatorRunner from '../components/ExamSimulatorRunner';

export default function StudentPracticeView({ onNavigate }) {
  const [practicas, setPracticas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMateria, setFilterMateria] = useState('todas');
  const [filterTab, setFilterTab] = useState('pendientes'); // 'pendientes' | 'aprobadas' | 'todas'
  const [selectedPracticaId, setSelectedPracticaId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const loadData = () => {
    setLoading(true);
    aiPracticeAPI.estudiantePracticas()
      .then(res => {
        setPracticas(res.practicas || []);
      })
      .catch(err => {
        console.error('Error cargando simuladores:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Evaluaciones divididas por estado: cualquier quiz ya rendido pasa a Realizadas con su Nota IA
  const pendientesPorHacer = practicas.filter(p => (p.total_intentos || 0) === 0);
  const realizadas = practicas.filter(p => (p.total_intentos || 0) > 0);

  const basePracticas = filterTab === 'pendientes'
    ? pendientesPorHacer
    : filterTab === 'realizadas'
    ? realizadas
    : practicas;

  // Extraer lista única de materias para el filtro
  const materias = Array.from(new Set(practicas.map(p => p.materia_nombre)));

  const filteredPracticas = filterMateria === 'todas'
    ? basePracticas
    : basePracticas.filter(p => p.materia_nombre === filterMateria);

  const completadas = realizadas.length;
  const total = practicas.length;
  const progresoPct = total > 0 ? Math.round((completadas / total) * 100) : 0;

  return (
    <div style={{ maxWidth: 1150, margin: '0 auto', padding: '1.5rem 1rem' }}>
      {/* Toast Alert */}
      {toastMessage && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 999999,
          background: '#0F172A', color: '#FFFFFF', padding: '12px 20px',
          borderRadius: 8, boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13
        }}>
          <CheckCircle size={16} color="#10B981" /> {toastMessage}
        </div>
      )}

      {/* Banner Principal */}
      <div style={{
        background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 50%, #4338CA 100%)',
        borderRadius: '1rem', padding: '1.8rem 2rem', color: '#FFFFFF',
        marginBottom: '1.8rem', boxShadow: '0 10px 25px -5px rgba(49, 46, 129, 0.3)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16
      }}>
        <div style={{ maxWidth: 620 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.15)', padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 800, marginBottom: 10 }}>
            <Sparkles size={13} color="#FDE047" /> Inteligencia Artificial Educativa
          </div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
            Evaluaciones y Simuladores con IA
          </h1>
          <p style={{ margin: '8px 0 0', fontSize: '0.9rem', color: '#C7D2FE', lineHeight: 1.5 }}>
            Consulta y rinde tus evaluaciones pendientes generadas por la IA según el avance de tus materias.
          </p>
        </div>

        {/* KPI de Rendimiento */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.1)', backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255,255,255,0.2)', borderRadius: '0.85rem',
          padding: '1.2rem 1.6rem', minWidth: 200, textAlign: 'center'
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#E0E7FF', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Evaluaciones Pendientes
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 900, color: '#FFFFFF', margin: '4px 0' }}>
            {pendientesPorHacer.length} <span style={{ fontSize: '1rem', fontWeight: 600, color: '#A5B4FC' }}>/ {total}</span>
          </div>
          <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 9999, height: 6, overflow: 'hidden', marginTop: 8 }}>
            <div style={{ height: '100%', background: '#34D399', width: `${progresoPct}%`, transition: 'width 0.4s' }} />
          </div>
          <div style={{ fontSize: 11, color: '#A5B4FC', marginTop: 4, fontWeight: 600 }}>
            {completadas} superadas ({progresoPct}% completado)
          </div>
        </div>
      </div>

      {/* Tabs Principales: Pendientes por Hacer vs Realizadas y Notas IA vs Todas */}
      <div style={{ display: 'flex', gap: 8, marginBottom: '1rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => setFilterTab('pendientes')}
          style={{
            padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
            fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6,
            background: filterTab === 'pendientes' ? '#1E3A8A' : '#F1F5F9',
            color: filterTab === 'pendientes' ? '#FFFFFF' : '#475569',
            boxShadow: filterTab === 'pendientes' ? '0 2px 4px rgba(30,58,138,0.2)' : 'none'
          }}
        >
          <Clock size={14} /> Pendientes por Hacer ({pendientesPorHacer.length})
        </button>
        <button
          onClick={() => setFilterTab('realizadas')}
          style={{
            padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
            fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6,
            background: filterTab === 'realizadas' ? '#059669' : '#F1F5F9',
            color: filterTab === 'realizadas' ? '#FFFFFF' : '#475569',
            boxShadow: filterTab === 'realizadas' ? '0 2px 4px rgba(5,150,105,0.2)' : 'none'
          }}
        >
          <CheckCircle size={14} /> Realizadas y Notas IA ({realizadas.length})
        </button>
        <button
          onClick={() => setFilterTab('todas')}
          style={{
            padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
            fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6,
            background: filterTab === 'todas' ? '#475569' : '#F1F5F9',
            color: filterTab === 'todas' ? '#FFFFFF' : '#475569'
          }}
        >
          Todas ({practicas.length})
        </button>
      </div>

      {/* Toolbar y Filtros por Asignatura */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.4rem', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Filter size={13} /> Filtrar por Asignatura:
          </span>
          <button
            onClick={() => setFilterMateria('todas')}
            style={{
              padding: '5px 12px', borderRadius: 20, border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: 12, transition: 'all 0.15s',
              background: filterMateria === 'todas' ? '#4F46E5' : '#F1F5F9',
              color: filterMateria === 'todas' ? '#FFFFFF' : '#475569'
            }}
          >
            Todas ({basePracticas.length})
          </button>
          {materias.map(m => {
            const countInMateria = basePracticas.filter(p => p.materia_nombre === m).length;
            return (
              <button
                key={m}
                onClick={() => setFilterMateria(m)}
                style={{
                  padding: '5px 12px', borderRadius: 20, border: 'none', cursor: 'pointer',
                  fontWeight: 700, fontSize: 12, transition: 'all 0.15s',
                  background: filterMateria === m ? '#4F46E5' : '#F1F5F9',
                  color: filterMateria === m ? '#FFFFFF' : '#475569'
                }}
              >
                {m} ({countInMateria})
              </button>
            );
          })}
        </div>

        <button
          onClick={loadData}
          style={{
            background: 'none', border: '1px solid #E2E8F0', borderRadius: 8,
            padding: '6px 12px', fontSize: 12, fontWeight: 700, color: '#475569',
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
          }}
        >
          <RefreshCw size={12} /> Actualizar
        </button>
      </div>

      {/* Grid de Simuladores */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: '#64748B' }}>
          <RefreshCw size={28} color="#4F46E5" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 10px' }} />
          <p style={{ margin: 0, fontWeight: 700 }}>Cargando simuladores de tus materias...</p>
        </div>
      ) : filteredPracticas.length === 0 ? (
        <div style={{
          background: '#FFFFFF', border: '2px dashed #E2E8F0', borderRadius: '1rem',
          padding: '3rem 2rem', textAlign: 'center', color: '#64748B'
        }}>
          {filterTab === 'pendientes' ? (
            <>
              <CheckCircle size={46} style={{ color: '#10B981', margin: '0 auto 10px' }} />
              <h3 style={{ margin: 0, color: '#065F46', fontWeight: 800 }}>¡Estás al día con tus evaluaciones!</h3>
              <p style={{ margin: '6px auto 0', maxWidth: 480, fontSize: '0.86rem', color: '#64748B' }}>
                No tienes evaluaciones diagnósticas ni simuladores IA pendientes por hacer en este momento.
              </p>
              {realizadas.length > 0 && (
                <button
                  onClick={() => setFilterTab('realizadas')}
                  style={{
                    marginTop: 14, padding: '7px 16px', background: '#F0FDF4', color: '#166534',
                    border: '1px solid #BBF7D0', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer'
                  }}
                >
                  Ver mis {realizadas.length} notas de Evaluación IA →
                </button>
              )}
            </>
          ) : (
            <>
              <BookOpen size={42} style={{ color: '#94A3B8', margin: '0 auto 10px', opacity: 0.6 }} />
              <h3 style={{ margin: 0, color: '#1E293B', fontWeight: 800 }}>No hay evaluaciones en esta sección</h3>
              <p style={{ margin: '6px auto 0', maxWidth: 480, fontSize: '0.86rem', color: '#64748B' }}>
                A medida que tus docentes avancen temas en el aula, aparecerán aquí las evaluaciones correspondientes.
              </p>
            </>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.4rem' }}>
          {/* Tabla automática de Nota Evaluación IA */}
          {realizadas.length > 0 && filterTab !== 'pendientes' && (
            <div style={{
              background: '#FFFFFF', borderRadius: '0.9rem', border: '1px solid #C7D2FE',
              boxShadow: '0 2px 8px rgba(49, 46, 129, 0.06)', overflow: 'hidden'
            }}>
              <div style={{
                padding: '10px 16px', background: '#EEF2FF', borderBottom: '1px solid #C7D2FE',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8
              }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#312E81', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Award size={15} color="#4F46E5" /> Registro de Notas — Evaluación IA
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#4338CA' }}>
                  Sincronizado automáticamente con tu Boletín de Calificaciones
                </span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left', minWidth: 640 }}>
                  <thead>
                    <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Materia</th>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Evaluación / Tema IA</th>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Intentos</th>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#3730A3', textTransform: 'uppercase', textAlign: 'center', background: '#EEF2FF' }}>Nota Evaluación IA</th>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Estado</th>
                      <th style={{ padding: '9px 14px', fontSize: 11, fontWeight: 800, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {realizadas
                      .filter(p => filterMateria === 'todas' || p.materia_nombre === filterMateria)
                      .map((p, idx) => (
                        <tr key={`row_${p.id}`} style={{ borderBottom: '1px solid #F1F5F9', background: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                          <td style={{ padding: '10px 14px', fontWeight: 700, color: '#1E3A8A' }}>{p.materia_nombre}</td>
                          <td style={{ padding: '10px 14px', color: '#0F172A', fontWeight: 600 }}>{p.tema_titulo || p.titulo}</td>
                          <td style={{ padding: '10px 14px', textAlign: 'center', color: '#475569', fontWeight: 700 }}>{p.total_intentos}</td>
                          <td style={{ padding: '10px 14px', textAlign: 'center', background: '#F5F3FF' }}>
                            <span style={{
                              display: 'inline-block', padding: '3px 10px', borderRadius: 6, fontWeight: 900, fontSize: 13,
                              background: p.aprobado ? '#DCFCE7' : '#FEF3C7',
                              color: p.aprobado ? '#166534' : '#92400E',
                              border: `1px solid ${p.aprobado ? '#86EFAC' : '#FDE68A'}`
                            }}>
                              {p.mejor_puntaje} / 100
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <span style={{
                              fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 10,
                              background: p.aprobado ? '#ECFDF5' : '#FFFBEB',
                              color: p.aprobado ? '#059669' : '#B45309'
                            }}>
                              {p.aprobado ? 'Aprobado' : 'Por mejorar'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedPracticaId(p.id)}
                              style={{
                                padding: '4px 10px', borderRadius: 6, border: '1px solid #C7D2FE',
                                background: '#EEF2FF', color: '#3730A3', fontSize: 11.5, fontWeight: 700, cursor: 'pointer'
                              }}
                            >
                              Reintentar
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1.2rem' }}>
          {filteredPracticas.map(p => {
            const aprobado = p.aprobado;
            const tieneIntentos = p.total_intentos > 0;

            return (
              <div
                key={p.id}
                style={{
                  background: '#FFFFFF',
                  borderRadius: '1rem',
                  border: `1.5px solid ${aprobado ? '#BBF7D0' : '#E2E8F0'}`,
                  boxShadow: '0 2px 5px rgba(15,23,42,0.04)',
                  padding: '1.4rem',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'transform 0.15s, box-shadow 0.15s'
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 8px 16px rgba(15,23,42,0.08)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 2px 5px rgba(15,23,42,0.04)'; }}
              >
                {/* Header de la tarjeta */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div>
                    <span style={{
                      background: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE',
                      fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6
                    }}>
                      {p.materia_nombre}
                    </span>
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 4 }}>
                      Docente: {p.docente_nombre}
                    </div>
                  </div>

                  {aprobado ? (
                    <span style={{
                      background: '#DCFCE7', color: '#166534', fontSize: 11, fontWeight: 800,
                      padding: '3px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 4
                    }}>
                      <CheckCircle size={12} /> Aprobado ({p.mejor_puntaje} pts)
                    </span>
                  ) : tieneIntentos ? (
                    <span style={{
                      background: '#FEF3C7', color: '#92400E', fontSize: 11, fontWeight: 800,
                      padding: '3px 8px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', gap: 4
                    }}>
                      Por mejorar ({p.mejor_puntaje} pts)
                    </span>
                  ) : (
                    <span style={{
                      background: '#F1F5F9', color: '#475569', fontSize: 11, fontWeight: 700,
                      padding: '3px 8px', borderRadius: 12
                    }}>
                      Nuevo Reto
                    </span>
                  )}
                </div>

                {/* Título del tema y práctica */}
                <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.35 }}>
                  {p.titulo}
                </h3>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#4F46E5', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <BookOpen size={12} /> Tema: {p.tema_titulo}
                </div>

                <p style={{ margin: '0 0 14px', fontSize: '0.82rem', color: '#475569', lineHeight: 1.45, flex: 1 }}>
                  {p.descripcion}
                </p>

                {/* Badges de meta y premios */}
                <div style={{
                  display: 'flex', gap: 8, flexWrap: 'wrap',
                  background: '#F8FAFC', padding: '8px 10px', borderRadius: 8, marginBottom: 14
                }}>
                  <span style={{ fontSize: 11, color: '#334155', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Target size={12} color="#4F46E5" /> {p.total_preguntas} ejercicios
                  </span>
                  <span style={{ fontSize: 11, color: '#334155', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} color="#0284C7" /> ~{p.tiempo_limite_minutos} min
                  </span>
                  <span style={{ fontSize: 11, color: '#92400E', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Star size={11} color="#D97706" /> +{p.recompensa_xp} XP
                  </span>
                  <span style={{ fontSize: 11, color: '#854D0E', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Gift size={11} color="#CA8A04" /> +{p.recompensa_coins} Coins
                  </span>
                </div>

                {/* Botón de Acción */}
                <button
                  onClick={() => setSelectedPracticaId(p.id)}
                  style={{
                    width: '100%',
                    padding: '0.65rem 1rem',
                    background: aprobado ? '#F0FDF4' : 'linear-gradient(135deg, #4F46E5, #6366F1)',
                    color: aprobado ? '#166534' : '#FFFFFF',
                    border: aprobado ? '1.5px solid #BBF7D0' : 'none',
                    borderRadius: '0.6rem',
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: aprobado ? 'none' : '0 2px 4px rgba(79, 70, 229, 0.25)',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={e => {
                    if (aprobado) e.currentTarget.style.background = '#DCFCE7';
                  }}
                  onMouseLeave={e => {
                    if (aprobado) e.currentTarget.style.background = '#F0FDF4';
                  }}
                >
                  <Play size={13} fill={aprobado ? '#166534' : '#FFFFFF'} />
                  {aprobado ? 'Repasar / Volver a Practicar' : tieneIntentos ? 'Reintentar Simulador' : '🎯 Practicar para el Examen'}
                </button>
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* Modal Runner del Examen */}
      {selectedPracticaId && (
        <ExamSimulatorRunner
          practicaId={selectedPracticaId}
          onClose={() => {
            setSelectedPracticaId(null);
            loadData();
          }}
          onCompleted={(res) => {
            window.dispatchEvent(new CustomEvent('edusmart:notifs-updated'));
            loadData();
            showToast(`¡Simulador completado con nota de ${res.puntaje}/100!`);
          }}
        />
      )}
    </div>
  );
}

