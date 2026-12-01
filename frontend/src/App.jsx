import { Component, useState, useEffect, lazy, Suspense } from 'react';
import './index.css';
import { authAPI, commonAPI } from './api';
import { Sidebar, Topbar, Loading, NotificationPanel, Modal, JoinSpaceModal } from './components';
import { AuthManager } from './pages/Auth';
import StudentDashboard from './pages/StudentDashboard';
import MyTasks from './pages/MyTasks';
import { StudentEspaciosView } from './pages/StudentViews';
import TeacherDashboard from './pages/TeacherDashboard';
import {
  TeacherTasksView,
  TeacherEvaluacionesIAView,
  CreateTaskForm,
  TeacherSubmissionsView,
  TeacherGradebookView,
  TeacherStudentsView,
  TeacherReportsView
} from './pages/TeacherViews';

const UserProfileView = lazy(() => import('./pages/UserProfileView'));
const ColegiosPage = lazy(() => import('./pages/ColegiosPage'));
const ColegioDetallePage = lazy(() => import('./pages/ColegioDetallePage'));
const CursoPage = lazy(() => import('./pages/CursoPage'));
const ImportStudentsPage = lazy(() => import('./pages/ImportStudentsPage'));
const ImportarCalificacionesPage = lazy(() => import('./pages/ImportarCalificacionesPage'));
const EspacioDetallePage = lazy(() => import('./pages/EspacioDetallePage'));
const ListaExcelDocente = lazy(() => import('./pages/ListaExcelDocente'));
const StudentPracticeView = lazy(() => import('./pages/StudentPracticeView'));
const StudentAcademicProgressView = lazy(() => import('./pages/StudentAcademicProgressView'));

function TeacherResultadosYNotasPage({ onNavigate, refreshKey, lastCreatedTask }) {
  const [subVista, setSubVista] = useState('planilla'); // 'planilla' | 'boletines'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
        background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 10, padding: '8px 14px'
      }}>
        <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: 8, gap: 4 }}>
          <button
            type="button"
            onClick={() => setSubVista('planilla')}
            style={{
              padding: '6px 14px', borderRadius: 6, border: 'none', cursor: 'pointer',
              fontSize: 12.5, fontWeight: 700,
              background: subVista === 'planilla' ? '#1E3A8A' : 'transparent',
              color: subVista === 'planilla' ? '#FFFFFF' : '#475569'
            }}
          >
            Cuaderno de Notas y Tareas (Excel)
          </button>
          <button
            type="button"
            onClick={() => setSubVista('boletines')}
            style={{
              padding: '6px 14px', borderRadius: 6, border: 'none', cursor: 'pointer',
              fontSize: 12.5, fontWeight: 700,
              background: subVista === 'boletines' ? '#1E3A8A' : 'transparent',
              color: subVista === 'boletines' ? '#FFFFFF' : '#475569'
            }}
          >
            Boletines Trimestrales, Analítica y Auditoría
          </button>
        </div>
      </div>

      {subVista === 'planilla' ? (
        <ListaExcelDocente
          mode="planilla"
          onNavigate={onNavigate}
          refreshKey={refreshKey}
          lastCreatedTask={lastCreatedTask}
        />
      ) : (
        <TeacherGradebookView
          onNavigate={onNavigate}
          embedded={true}
          onOpenPlanilla={() => setSubVista('planilla')}
        />
      )}
    </div>
  );
}

// ============================================================
// PAGE TITLES
// ============================================================
const PAGE_TITLES = {
  // ── COMUNES ─────────────────────────────────────────────
  'dashboard':              ['Inicio',                     'Resumen de actividad académica'],
  'mi-perfil':              ['Mi Perfil',                  'Datos personales y configuración de cuenta'],

  // ── DOCENTE ─────────────────────────────────────────────
  'colegios':               ['Mis Colegios y Cursos',      'Instituciones educativas y estructura académica'],
  'colegio-detalle':        ['Detalle del Colegio',        'Cursos, materias y estudiantes de la institución'],
  'espacios':               ['Mis Espacios',               'Espacios académicos y materias asignadas'],
  'espacio-detalle':        ['Espacio Académico',          'Tareas, recursos y seguimiento del espacio'],
  'tareas':                 ['Tareas',                     'Supervisión y publicación de actividades académicas'],
  'mis-tareas':             ['Tareas',                     'Supervisión y publicación de actividades académicas'],
  'evaluaciones-ia':        ['Evaluaciones IA',            'Generación automática de evaluaciones por tema y avance curricular'],
  'crear-tarea':            ['Nueva Tarea',                'Publicación de actividades para cursos'],
  'entregas':               ['Entregas',                   'Revisión y calificación de trabajos recibidos'],
  'resultados':             ['Resultados y Notas',         'Cuaderno pedagógico tipo Excel, tareas por trimestre y boletines'],
  'calificaciones':         ['Calificaciones',             'Cuaderno pedagógico tipo Excel, tareas por trimestre y boletines'],
  'seguimiento':            ['Seguimiento de Alumnos',     'Monitoreo integral del desempeño estudiantil'],
  'reportes':               ['Reportes',                   'Análisis institucional de rendimiento académico'],
  'lista-excel':            ['Lista de Estudiantes',       'Directorio de estudiantes y contacto de tutores por curso y materia'],
  'retos':                  ['Retos Gamificados',          'Desafíos de aprendizaje y recompensas con IA'],

  // ── ESTUDIANTE ───────────────────────────────────────────
  'espacios-est':           ['Mis Espacios',               'Espacios académicos en los que participo'],
  'practicas':              ['Simuladores de Examen IA',   'Ejercicios didácticos generados con inteligencia artificial'],
  'simuladores':            ['Simuladores de Examen IA',   'Ejercicios didácticos y práctica por avance docente'],
  'retroalimentacion':      ['Retroalimentación',          'Observaciones y comentarios formativos del docente'],
  'mi-progreso':            ['Mi Progreso',                'Indicadores de avance y desempeño académico'],
  'presentar-tarea':        ['Presentar Tarea',            'Envío de trabajos y archivos adjuntos'],

  // ── SUBPÁGINAS (sin ítem en sidebar) ────────────────────
  'teacher_courses':        ['Administración del Curso',   'Gestión de estudiantes y asignaturas'],
  'import_students':        ['Importar Estudiantes',       'Carga masiva desde archivo Excel'],
  'importar_calificaciones':['Importar Calificaciones',    'Carga de notas desde archivo Excel'],
};

class ViewErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.sectionKey !== this.props.sectionKey && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-container" style={{ maxWidth: 640, margin: '40px auto' }}>
          <div style={{
            background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 12,
            padding: 24, color: '#991B1B'
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>
              Ocurrió un error al mostrar esta sección
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#7F1D1D' }}>
              {this.state.error?.message || 'Error inesperado de renderizado.'}
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => this.setState({ hasError: false, error: null })}
              >
                Reintentar vista
              </button>
              {this.props.onReset && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    this.setState({ hasError: false, error: null });
                    this.props.onReset();
                  }}
                >
                  Volver al Inicio
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [authState, setAuthState] = useState({ loading: true, user: null, roleInfo: {} });
  const [section, setSection] = useState('dashboard');
  const [extraData, setExtraData] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showTeacherCreate, setShowTeacherCreate] = useState(false);
  const [showStudentJoin, setShowStudentJoin] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [taskSyncVersion, setTaskSyncVersion] = useState(0);
  const [lastCreatedTask, setLastCreatedTask] = useState(null);

  const loadNotifications = () => {
    commonAPI.notifications()
      .then(setNotifications)
      .catch(console.error);
  };

  // Check auth session on load
  useEffect(() => {
    authAPI.me()
      .then(res => {
        if (res.authenticated && res.user) {
          setAuthState({ loading: false, user: res.user, roleInfo: res.role_info || {} });
          loadNotifications();
        } else {
          setAuthState({ loading: false, user: null, roleInfo: {} });
        }
      })
      .catch(() => setAuthState({ loading: false, user: null, roleInfo: {} }));
  }, []);

  useEffect(() => {
    if (!authState.user) return undefined;
    const handleNotifsUpdated = () => {
      loadNotifications();
    };
    window.addEventListener('edusmart:notifs-updated', handleNotifsUpdated);
    return () => window.removeEventListener('edusmart:notifs-updated', handleNotifsUpdated);
  }, [authState.user]);

  const handleLoginSuccess = (res) => {
    setAuthState({ loading: false, user: res.user, roleInfo: res.role_info || {} });
    setSection('dashboard');
    loadNotifications();
  };

  const handleLogout = async () => {
    try { await authAPI.logout(); } catch {}
    setAuthState({ loading: false, user: null, roleInfo: {} });
    setSection('dashboard');
  };

  const handleNavigate = (newSection, data = {}) => {
    setSidebarOpen(false);
    if (newSection === 'crear-tarea' && authState.user?.rol === 'DOCENTE') {
      setShowTeacherCreate(true);
      return;
    }
    setSection(newSection);
    setExtraData(data);
    setShowNotifs(false);
  };

  const handleMarkRead = async () => {
    await commonAPI.markNotificationsRead().catch(console.error);
    setNotifications(prev => prev.map(n => ({ ...n, leida: true })));
  };

  const handleSelectNotification = (n) => {
    setShowNotifs(false);
    if (!n) return;
    const isTeacher = authState.user?.rol === 'DOCENTE';
    const msgLower = String(n.mensaje || '').toLowerCase();
    if (n.tarea_id) {
      if (isTeacher) {
        handleNavigate('entregas', { filterTaskId: n.tarea_id });
      } else {
        handleNavigate('tareas', { taskId: n.tarea_id });
      }
      return;
    }
    if (msgLower.includes('evaluación con ia') || msgLower.includes('evaluaciones ia') || msgLower.includes('simulador')) {
      handleNavigate('evaluaciones-ia');
      return;
    }
    if (n.espacio_id) {
      handleNavigate(isTeacher ? 'espacio-detalle' : 'espacio_detail', { espacioId: n.espacio_id });
    }
  };

  if (authState.loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF9F8' }}>
        <Loading text="Iniciando entorno EDUSMART..." />
      </div>
    );
  }

  if (!authState.user) {
    return <AuthManager onAuthSuccess={handleLoginSuccess} />;
  }

  const { user } = authState;
  const unreadCount = notifications.filter(n => !n.leida).length;
  const pageInfo = PAGE_TITLES[section] || ['EDUSMART', ''];

  // Router by role and section
  const renderCurrentView = () => {
    const role = user.rol;

    if (role === 'ESTUDIANTE') {
      switch (section) {
        case 'dashboard':
          return <StudentDashboard user={user} onNavigate={handleNavigate} />;
        case 'evaluaciones-ia':
        case 'practicas':
        case 'simuladores':
        case 'practicas-ia':
          return <StudentPracticeView onNavigate={handleNavigate} />;
        case 'mis-tareas':
        case 'tareas':
          return <MyTasks initialTaskId={extraData?.taskId} initialFilter={extraData?.filtro || 'pendientes'} onNavigate={handleNavigate} />;
        case 'presentar-tarea':
          return <MyTasks initialTaskId={extraData?.taskId} initialFilter="pendientes" onNavigate={handleNavigate} />;
        case 'entregas':
          return <MyTasks initialTaskId={extraData?.taskId} initialFilter="entregadas_calificadas" onNavigate={handleNavigate} />;
        case 'calificaciones-progreso':
        case 'resultados':
        case 'calificaciones':
        case 'retroalimentacion':
        case 'mi-progreso':
        case 'progreso':
          return <StudentAcademicProgressView defaultTab={extraData?.tab || 'notas_retro'} onNavigate={handleNavigate} />;
        case 'espacios':
        case 'mis-espacios':
          return <StudentEspaciosView user={user} onNavigate={handleNavigate} />;
        case 'espacio_detail':
        case 'espacio-detalle':
          return <EspacioDetallePage user={user} espacioId={extraData?.espacioId} defaultTab={extraData?.defaultTab} onBack={() => handleNavigate('mis-espacios')} />;
        case 'mi-perfil':
          return <UserProfileView user={user} roleInfo={authState.roleInfo} onLogout={handleLogout} />;
        default:
          return <StudentDashboard user={user} onNavigate={handleNavigate} />;
      }
    }

    if (role === 'DOCENTE') {
      switch (section) {
        // ── MENÚ PRINCIPAL ──────────────────────────────────
        case 'dashboard':
          return <TeacherDashboard user={user} onNavigate={handleNavigate} onOpenCreateTask={() => setShowTeacherCreate(true)} />;

        case 'colegios':
          return <ColegiosPage user={user} onNavigate={handleNavigate} />;

        case 'espacios':
          return <ColegiosPage user={user} onNavigate={handleNavigate} />; // Mis Espacios muestra vista Teams por colegios y materias

        // ── SUBPÁGINAS de Colegios/Espacios (no en sidebar) ─
        case 'colegio-detalle':
          return <ColegioDetallePage colegio={extraData?.colegio} onBack={() => handleNavigate('colegios')} onNavigate={handleNavigate} />;

        case 'espacio-detalle':
          return <EspacioDetallePage user={user} espacioId={extraData?.espacioId} defaultTab={extraData?.defaultTab} onBack={() => handleNavigate(extraData?.fromColegio ? 'colegio-detalle' : 'colegios', extraData)} />;

        case 'teacher_courses':
          return <CursoPage onNavigate={handleNavigate} colegioId={extraData?.colegioId} cursoId={extraData?.cursoId} />;

        case 'import_students':
          return <ImportStudentsPage onNavigate={handleNavigate} cursoId={extraData?.cursoId} />;

        case 'importar_calificaciones':
          return <ImportarCalificacionesPage onNavigate={handleNavigate} cursoId={extraData?.cursoId} tareaId={extraData?.tareaId} />;

        // ── GESTIÓN ACADÉMICA ────────────────────────────────
        case 'tareas':
        case 'mis-tareas':  // alias para compatibilidad con navegación interna
          return <TeacherTasksView onNavigate={handleNavigate} onOpenCreate={() => setShowTeacherCreate(true)} refreshKey={taskSyncVersion} />;

        case 'evaluaciones-ia':
          return <TeacherEvaluacionesIAView onNavigate={handleNavigate} />;

        case 'entregas':
          return <TeacherSubmissionsView initialTaskId={extraData?.filterTaskId} onNavigate={handleNavigate} />;

        case 'resultados':
        case 'calificaciones':
          return (
            <TeacherResultadosYNotasPage
              onNavigate={handleNavigate}
              refreshKey={taskSyncVersion}
              lastCreatedTask={lastCreatedTask}
            />
          );

        case 'seguimiento':
          return <TeacherStudentsView onNavigate={handleNavigate} />;

        case 'reportes':
          return <TeacherReportsView onNavigate={handleNavigate} />;

        case 'lista-excel':
          return <ListaExcelDocente mode="roster" onNavigate={handleNavigate} refreshKey={taskSyncVersion} />;

        // ── PERFIL ───────────────────────────────────────────
        case 'mi-perfil':
          return <UserProfileView user={user} roleInfo={authState.roleInfo} onLogout={handleLogout} />;

        default:
          return <TeacherDashboard user={user} onNavigate={handleNavigate} onOpenCreateTask={() => setShowTeacherCreate(true)} />;
      }
    }

    return <StudentDashboard user={user} onNavigate={handleNavigate} />;
  };

  return (
    <div className="app-layout">
      {/* Sidebar EduSmart */}
      <Sidebar
        user={user}
        roleInfo={authState.roleInfo}
        activeSection={section}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        notifCount={unreadCount}
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <div className="app-content">
        {/* Topbar EduSmart */}
        <Topbar
          title={pageInfo[0]}
          subtitle={pageInfo[1]}
          user={user}
          notifCount={unreadCount}
          onOpenNotifications={() => setShowNotifs(!showNotifs)}
          onOpenQuickAction={() => {
            if (user?.rol === 'DOCENTE') {
              setShowTeacherCreate(true);
            } else {
              setShowStudentJoin(true);
            }
          }}
          onNavigate={handleNavigate}
          onToggleMobileMenu={() => setSidebarOpen(prev => !prev)}
        />

        {showNotifs && (
          <NotificationPanel
            notifications={notifications}
            onMarkRead={handleMarkRead}
            onSelectNotification={handleSelectNotification}
            onClose={() => setShowNotifs(false)}
          />
        )}

        <main className="main-view-wrapper" style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
          <ViewErrorBoundary sectionKey={section} onReset={() => handleNavigate('dashboard')}>
            <Suspense fallback={<Loading text="Cargando vista..." />}>
              {renderCurrentView()}
            </Suspense>
          </ViewErrorBoundary>
        </main>
      </div>

      {/* Modal: Join Space (Estudiante) */}
      <JoinSpaceModal
        open={showStudentJoin}
        onClose={() => setShowStudentJoin(false)}
        onSuccess={() => {
          setShowStudentJoin(false);
          handleNavigate('espacios');
        }}
      />

      {/* Modal: Create Task (Accessible from anywhere by Docente) */}
      <Modal
        open={showTeacherCreate}
        onClose={() => setShowTeacherCreate(false)}
        title="Crear Nueva Tarea Académica"
      >
        <CreateTaskForm
          onSuccess={(res) => {
            setShowTeacherCreate(false);
            setLastCreatedTask(res?.tarea || null);
            setTaskSyncVersion(v => v + 1);
            if (section !== 'resultados' && section !== 'calificaciones' && section !== 'mis-tareas' && section !== 'tareas') {
              setSection('mis-tareas');
            }
          }}
          onCancel={() => setShowTeacherCreate(false)}
        />
      </Modal>
    </div>
  );
}
