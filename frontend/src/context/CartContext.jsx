import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';

const CartContext = createContext();

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart debe usarse dentro de CartProvider');
  }
  return context;
};

export const CartProvider = ({ children }) => {
  const { isLoggedIn, user } = useAuth();
  const TIEMPO_EXPIRACION = 30 * 60 * 1000; 

  const [carrito, setCarrito] = useState([]);
  const getStorageKey = useCallback(() => {
    return user?.id ? `carrito_${user.id}` : 'carritoReservas';
  }, [user?.id]);

  const cargarCarrito = useCallback(() => {
    try {
      const storageKey = getStorageKey();
      const carritoGuardado = localStorage.getItem(storageKey);
      
      if (!carritoGuardado) return [];

      const data = JSON.parse(carritoGuardado);
      
      // Si tiene estructura con expiración
      if (data.expiracion) {
        if (Date.now() > data.expiracion) {
          localStorage.removeItem(storageKey);
          console.log('⏰ Carrito expirado');
          return [];
        }
        console.log('✅ Carrito recuperado:', data.items.length, 'items');
        return data.items;
      }
      
      // Compatibilidad con formato antiguo 
      console.log('Carrito recuperado (formato antiguo):', data.length, 'items');
      return Array.isArray(data) ? data : [];
    } catch (error) {
      console.error('❌ Error cargando carrito:', error);
      return [];
    }
  }, [getStorageKey]);

  // Cargar carrito cuando cambia el usuario
  useEffect(() => {
    if (isLoggedIn && user?.id) {
      const carritoUsuario = cargarCarrito();
      setCarrito(carritoUsuario);
    } else {
      // Si no está logueado, limpiar carrito
      setCarrito([]);
    }
  }, [isLoggedIn, user?.id, cargarCarrito]);

  // Guardar carrito en localStorage cada vez que cambie
  useEffect(() => {
    if (!isLoggedIn || !user?.id) return;

    const storageKey = getStorageKey();
    
    if (carrito.length > 0) {
      const carritoConExpiracion = {
        items: carrito,
        timestamp: Date.now(),
        expiracion: Date.now() + TIEMPO_EXPIRACION
      };
      localStorage.setItem(storageKey, JSON.stringify(carritoConExpiracion));
      console.log('💾 Carrito guardado:', carrito.length, 'items');
    } else {
      localStorage.removeItem(storageKey);
      console.log('🗑️ Carrito limpiado');
    }
  }, [carrito, isLoggedIn, user?.id, getStorageKey, TIEMPO_EXPIRACION]);

  const agregarAlCarrito = useCallback((item) => {
    setCarrito(prev => [...prev, { ...item, id: `${Date.now()}_${Math.random()}` }]);
  }, []);

  const eliminarDelCarrito = useCallback((itemId) => {
    setCarrito(prev => prev.filter(item => item.id !== itemId));
  }, []);

  const limpiarCarrito = useCallback(() => {
    setCarrito([]);
    const storageKey = getStorageKey();
    localStorage.removeItem(storageKey);
  }, [getStorageKey]);

  const calcularTiempoRestante = useCallback(() => {
    try {
      const storageKey = getStorageKey();
      const carritoGuardado = localStorage.getItem(storageKey);
      
      if (!carritoGuardado) return null;

      const data = JSON.parse(carritoGuardado);
      
      // Si no tiene estructura de expiración, retornar null
      if (!data.expiracion) return null;

      const tiempoRestante = data.expiracion - Date.now();
      
      if (tiempoRestante <= 0) {
        limpiarCarrito();
        return null;
      }
      
      return Math.floor(tiempoRestante / 60000); // minutos
    } catch {
      return null;
    }
  }, [getStorageKey, limpiarCarrito]);

  const value = {
    carrito,
    agregarAlCarrito,
    eliminarDelCarrito,
    limpiarCarrito,
    calcularTiempoRestante,
    cantidadItems: carrito.length
  };

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
};