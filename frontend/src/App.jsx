import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from './context/CartContext';
import { NotificationProvider } from './components/Notificaciones/NotificationProvider';
import './utils/debugNotifications';

// Pages existentes
import Inicio from "./pages/Inicio";
import Auth from "./pages/Auth";
import Pago from "./pages/Pago";
import MisReservas from './pages/MisReservas';
import Habitaciones from "./pages/Habitaciones";
import ProgramaFidelizacion from "./pages/ProgramaFidelizacion";
import Descubre from "./pages/Descubre";
import Contacto from "./pages/Contacto";
import DetallePago from './pages/DetallePago';
import EditarPerfil from './pages/EditarPerfil';

// Verificación y recuperación
import RecuperarContrasena from "./pages/RecuperarContrasena";
import RestablecerContrasena from "./pages/RestablecerContrasena";
import VerificarEmail from "./pages/VerificarEmail";

// Notification Components
import NotificationContainer from './components/Notificaciones/NotificationContainer';

import "./index.css";
import "./styles/notifications.css";

function App() {
  return (
    <Router>
      <AuthProvider>
        <CartProvider>
          <NotificationProvider>

            <Routes>
              {/* ── Páginas principales ── */}
              <Route path="/" element={<Inicio />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/pago" element={<Pago />} />
              <Route path="/habitaciones" element={<Habitaciones />} />
              <Route path="/fidelizacion" element={<ProgramaFidelizacion />} />
              <Route path="/mis-reservas" element={<MisReservas />} />
              <Route path="/descubre" element={<Descubre />} />
              <Route path="/contacto" element={<Contacto />} />
              <Route path="/detalle-pago" element={<DetallePago />} />
              <Route path="/perfil" element={<EditarPerfil />} />

              {/* ── Verificación de email ── */}
              {/* El backend envía: http://localhost:5173/verificar-email/:token */}
              <Route path="/verificar-email/:token" element={<VerificarEmail />} />

              {/* ──  Recuperación de contraseña ── */}
              {/* Paso 1: Solicitar email */}
              <Route path="/recuperar-contrasena" element={<RecuperarContrasena />} />
              {/* Paso 2: El backend envía: http://localhost:5173/restablecer-contrasena?token=XXXX */}
              <Route path="/restablecer-contrasena" element={<RestablecerContrasena />} />
            </Routes>

            {/* Popups automáticos de notificaciones (botón ya está en Header) */}
            <NotificationContainer />

          </NotificationProvider>
        </CartProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;