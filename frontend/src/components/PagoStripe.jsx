import React, { useState, useEffect } from 'react';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';
import { CheckCircle, Loader2, AlertCircle, Lock, CreditCard } from 'lucide-react';

// Estado para la promesa de Stripe
let stripePromise = null;

const CheckoutForm = ({ total, reservaIds, onPagoExitoso, onError }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });
  const [clienteInfo, setClienteInfo] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!stripe || !elements) {
      setMensaje({ tipo: 'error', texto: 'Stripe aún no está listo. Intenta de nuevo.' });
      return;
    }

    if (!clienteInfo) {
      setMensaje({ tipo: 'error', texto: 'Información del cliente no disponible.' });
      return;
    }

    setProcesando(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      //Crear Payment Intent en el backend (SIN enviar email/nombre)
      const token = localStorage.getItem('accessToken');
      const intentResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.STRIPE_CREAR_PAYMENT_INTENT}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`  // Enviar token de autenticación
        },
        body: JSON.stringify({
          total: total,
          reserva_ids: reservaIds,
          // YA NO enviamos email ni nombre - el backend los obtiene del usuario autenticado
        }),
      });

      const intentData = await intentResponse.json();

      if (!intentData.success) {
        throw new Error(intentData.error || 'Error al crear el intento de pago');
      }

      const clientSecret = intentData.client_secret;

      // Confirmar el pago con Stripe usando la info del backend
      const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement),
          billing_details: {
            name: intentData.cliente_nombre,  // Usar nombre del backend
            email: intentData.cliente_email,   // Usar email del backend
          },
        },
      });

      if (stripeError) {
        throw new Error(stripeError.message);
      }

      if (paymentIntent.status === 'succeeded') {
        // Confirmar el pago en el backend
        const confirmResponse = await fetch(`${API_BASE_URL}${API_ENDPOINTS.STRIPE_CONFIRMAR_PAGO}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            payment_intent_id: paymentIntent.id,
            reserva_ids: reservaIds,
          }),
        });

        const confirmData = await confirmResponse.json();

        if (!confirmData.success) {
          throw new Error(confirmData.error || 'Error al confirmar el pago en el servidor');
        }

        setMensaje({ 
          tipo: 'success', 
          texto: '¡Pago procesado exitosamente!' 
        });

        // Llamar al callback de éxito
        setTimeout(() => {
          onPagoExitoso({
            paymentIntentId: paymentIntent.id,
            amount: total,
            paymentData: confirmData,
          });
        }, 1000);

      } else {
        throw new Error('El pago no se pudo completar');
      }

    } catch (error) {
      console.error('Error en el pago:', error);
      setMensaje({ 
        tipo: 'error', 
        texto: error.message || 'Error al procesar el pago' 
      });
      onError(error.message || 'Error al procesar el pago');
    } finally {
      setProcesando(false);
    }
  };

  const cardElementOptions = {
    style: {
      base: {
        fontSize: '16px',
        color: '#424770',
        '::placeholder': {
          color: '#aab7c4',
        },
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '12px',
      },
      invalid: {
        color: '#9e2146',
        iconColor: '#9e2146',
      },
    },
    hidePostalCode: false,
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {mensaje.texto && (
        <div
          className={`p-3 rounded-lg flex items-center space-x-2 text-sm animate-in fade-in duration-300 ${
            mensaje.tipo === 'error'
              ? 'bg-red-100 border border-red-300 text-red-800'
              : 'bg-green-100 border border-green-300 text-green-800'
          }`}
        >
          {mensaje.tipo === 'error' ? (
            <AlertCircle size={16} className="flex-shrink-0" />
          ) : (
            <CheckCircle size={16} className="flex-shrink-0" />
          )}
          <span>{mensaje.texto}</span>
        </div>
      )}

      <div className="space-y-3">
        <label className="block text-sm font-medium text-gray-700">
          <CreditCard size={16} className="inline mr-2" />
          Información de la tarjeta
        </label>
        <div className="p-4 border-2 border-gray-300 rounded-lg bg-white focus-within:border-gray-600 transition-colors">
          <CardElement options={cardElementOptions} />
        </div>
      </div>

      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
        <p className="flex items-start">
          <Lock size={14} className="mr-2 mt-0.5 flex-shrink-0" />
          <span>
            <strong>Tarjetas de prueba:</strong><br />
            • 4242 4242 4242 4242 (Visa)<br />
            • 5555 5555 5555 4444 (Mastercard)<br />
            • Fecha: Cualquier fecha futura | CVC: Cualquier 3 dígitos
          </span>
        </p>
      </div>

      <div className="pt-4 border-t border-gray-300">
        <div className="flex justify-between items-center mb-4">
          <span className="text-lg font-semibold text-gray-800">Total a pagar:</span>
          <span className="text-2xl font-bold text-gray-900">${total.toFixed(2)}</span>
        </div>

        <button
          type="submit"
          disabled={!stripe || procesando}
          className={`w-full py-4 rounded-lg font-medium text-white transition duration-300 flex items-center justify-center shadow-md ${
            !stripe || procesando
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-gray-800 hover:bg-gray-700 hover:shadow-lg transform hover:scale-[1.02] active:scale-[0.98]'
          }`}
        >
          {procesando ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Procesando pago seguro...
            </>
          ) : (
            <>
              <Lock size={20} className="mr-2" />
              Pagar ${total.toFixed(2)} de forma segura
            </>
          )}
        </button>
      </div>

      <p className="text-xs text-center text-gray-500 flex items-center justify-center">
        <Lock size={12} className="mr-1" />
        Pago procesado de forma segura por Stripe
      </p>
    </form>
  );
};

const PagoStripe = ({ total, reservaIds, onPagoExitoso, onError }) => {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const cargarStripe = async () => {
      try {
        // Obtener la clave pública desde el backend
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.STRIPE_PUBLIC_KEY}`);
        if (!response.ok) {
          throw new Error('No se pudo obtener la configuración de Stripe');
        }

        const data = await response.json();
        
        if (!data.publicKey || !data.success) {
          throw new Error('Clave pública de Stripe no disponible');
        }

        // Cargar Stripe con la clave obtenida
        stripePromise = loadStripe(data.publicKey);
        setCargando(false);

      } catch (err) {
        console.error('Error cargando Stripe:', err);
        setError(err.message);
        setCargando(false);
        onError(err.message);
      }
    };

    cargarStripe();
  }, [onError]);

  if (cargando) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-white rounded-lg border-2 border-gray-200">
        <Loader2 className="w-10 h-10 animate-spin text-gray-600 mb-3" />
        <span className="text-gray-600 font-medium">Cargando pasarela de pago segura...</span>
        <span className="text-sm text-gray-500 mt-1">Powered by Stripe</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-100 border-2 border-red-300 rounded-lg">
        <div className="flex items-start">
          <AlertCircle size={20} className="mr-2 flex-shrink-0 text-red-600 mt-0.5" />
          <div>
            <p className="font-semibold text-red-800">Error al cargar el sistema de pagos</p>
            <p className="text-sm text-red-700 mt-1">{error}</p>
            <p className="text-xs text-red-600 mt-2">
              Por favor, recarga la página o contacta a soporte si el problema persiste.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white">
      <Elements stripe={stripePromise}>
        <CheckoutForm 
          total={total}
          reservaIds={reservaIds}
          onPagoExitoso={onPagoExitoso}
          onError={onError}
        />
      </Elements>
    </div>
  );
};

export default PagoStripe;