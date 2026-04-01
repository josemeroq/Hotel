from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.conf import settings
from django.utils.html import strip_tags


def send_verification_email(user, token):
    """
    Envía email de verificación al usuario
    """
    verification_url = f"{settings.FRONTEND_URL}/verificar-email/{token}"
    
    subject = '✅ Verifica tu cuenta - Manta Real Hotel'
    
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #57534e 0%, #292524 100%); 
                       color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }}
            .button {{ display: inline-block; padding: 15px 30px; background: #57534e; 
                      color: white; text-decoration: none; border-radius: 5px; 
                      font-weight: bold; margin: 20px 0; }}
            .button:hover {{ background: #44403c; }}
            .footer {{ text-align: center; padding: 20px; color: #666; font-size: 12px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🏨 Manta Real Hotel</h1>
                <p>Bienvenido a tu nueva experiencia de hospedaje</p>
            </div>
            <div class="content">
                <h2>¡Hola {user.nombre}!</h2>
                <p>Gracias por registrarte en Manta Real Hotel. Para completar tu registro, 
                   por favor verifica tu dirección de correo electrónico.</p>
                
                <p style="text-align: center;">
                    <a href="{verification_url}" class="button">
                        ✅ Verificar mi Email
                    </a>
                </p>
                
                <p>O copia y pega este enlace en tu navegador:</p>
                <p style="word-break: break-all; color: #666; font-size: 12px;">
                    {verification_url}
                </p>
                
                <p><strong>Este enlace expirará en 24 horas.</strong></p>
                
                <p>Si no creaste esta cuenta, puedes ignorar este correo.</p>
            </div>
            <div class="footer">
                <p>© 2025 Manta Real Hotel. Todos los derechos reservados.</p>
                <p>Este es un correo automático, por favor no respondas.</p>
            </div>
        </div>
    </body>
    </html>
    """
    
    plain_message = strip_tags(html_message)
    
    try:
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        return True
    except Exception as e:
        print(f"❌ Error al enviar email de verificación: {e}")
        return False


def send_password_reset_email(user, token):
    """
    Envía email de recuperación de contraseña
    """
    reset_url = f"{settings.FRONTEND_URL}/restablecer-contrasena/{token}"
    
    subject = '🔐 Restablece tu contraseña - Manta Real Hotel'
    
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); 
                       color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }}
            .button {{ display: inline-block; padding: 15px 30px; background: #dc2626; 
                      color: white; text-decoration: none; border-radius: 5px; 
                      font-weight: bold; margin: 20px 0; }}
            .button:hover {{ background: #991b1b; }}
            .footer {{ text-align: center; padding: 20px; color: #666; font-size: 12px; }}
            .warning {{ background: #fef3c7; border-left: 4px solid #f59e0b; 
                       padding: 15px; margin: 20px 0; border-radius: 5px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🏨 Manta Real Hotel</h1>
                <p>Recuperación de Contraseña</p>
            </div>
            <div class="content">
                <h2>¡Hola {user.nombre}!</h2>
                <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta.</p>
                
                <p style="text-align: center;">
                    <a href="{reset_url}" class="button">
                        🔐 Restablecer Contraseña
                    </a>
                </p>
                
                <p>O copia y pega este enlace en tu navegador:</p>
                <p style="word-break: break-all; color: #666; font-size: 12px;">
                    {reset_url}
                </p>
                
                <div class="warning">
                    <strong>⚠️ Importante:</strong>
                    <ul>
                        <li>Este enlace expirará en 1 hora</li>
                        <li>Solo puedes usar este enlace una vez</li>
                        <li>Si no solicitaste este cambio, ignora este correo</li>
                    </ul>
                </div>
                
                <p>Por tu seguridad, nunca compartas este enlace con nadie.</p>
            </div>
            <div class="footer">
                <p>© 2025 Manta Real Hotel. Todos los derechos reservados.</p>
                <p>Este es un correo automático, por favor no respondas.</p>
            </div>
        </div>
    </body>
    </html>
    """
    
    plain_message = strip_tags(html_message)
    
    try:
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        return True
    except Exception as e:
        print(f"❌ Error al enviar email de recuperación: {e}")
        return False


def send_welcome_email(user):
    """
    Envía email de bienvenida después de verificar
    """
    subject = '🎉 ¡Bienvenido a Manta Real Hotel!'
    
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); 
                       color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }}
            .button {{ display: inline-block; padding: 15px 30px; background: #16a34a; 
                      color: white; text-decoration: none; border-radius: 5px; 
                      font-weight: bold; margin: 20px 0; }}
            .features {{ background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }}
            .footer {{ text-align: center; padding: 20px; color: #666; font-size: 12px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎉 ¡Tu cuenta está verificada!</h1>
            </div>
            <div class="content">
                <h2>¡Hola {user.nombre}!</h2>
                <p>Tu cuenta ha sido verificada exitosamente. ¡Ya puedes disfrutar de todos 
                   nuestros servicios!</p>
                
                <div class="features">
                    <h3>¿Qué puedes hacer ahora?</h3>
                    <ul>
                        <li>✅ Realizar reservas en línea</li>
                        <li>🎁 Unirte al programa de fidelización</li>
                        <li>💰 Acumular puntos en cada estadía</li>
                        <li>🏆 Acceder a beneficios exclusivos</li>
                    </ul>
                </div>
                
                <p style="text-align: center;">
                    <a href="{settings.FRONTEND_URL}/login" class="button">
                        🚀 Comenzar Ahora
                    </a>
                </p>
            </div>
            <div class="footer">
                <p>© 2025 Manta Real Hotel. Todos los derechos reservados.</p>
            </div>
        </div>
    </body>
    </html>
    """
    
    plain_message = strip_tags(html_message)
    
    try:
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        return True
    except Exception as e:
        print(f"❌ Error al enviar email de bienvenida: {e}")
        return False


def send_password_changed_email(user):
    """
    Envía email de confirmación cuando se cambia la contraseña
    """
    subject = '🔐 Tu contraseña ha sido actualizada - Manta Real Hotel'
    
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
            .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
            .header {{ background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%); 
                       color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }}
            .content {{ background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px; }}
            .warning {{ background: #fee2e2; border-left: 4px solid #dc2626; 
                       padding: 15px; margin: 20px 0; border-radius: 5px; }}
            .footer {{ text-align: center; padding: 20px; color: #666; font-size: 12px; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🔐 Contraseña Actualizada</h1>
            </div>
            <div class="content">
                <h2>¡Hola {user.nombre}!</h2>
                <p>Tu contraseña ha sido cambiada exitosamente.</p>
                
                <div class="warning">
                    <strong>⚠️ Si no realizaste este cambio:</strong>
                    <p>Por favor contacta inmediatamente con nuestro soporte en 
                       <a href="mailto:soporte@mantareal.com">soporte@mantareal.com</a></p>
                </div>
                
                <p>Ya puedes iniciar sesión con tu nueva contraseña.</p>
            </div>
            <div class="footer">
                <p>© 2025 Manta Real Hotel. Todos los derechos reservados.</p>
            </div>
        </div>
    </body>
    </html>
    """
    
    plain_message = strip_tags(html_message)
    
    try:
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            html_message=html_message,
            fail_silently=False,
        )
        return True
    except Exception as e:
        print(f"❌ Error al enviar email de confirmación: {e}")
        return False