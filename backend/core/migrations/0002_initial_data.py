from django.db import migrations
from django.utils import timezone
from datetime import timedelta, date
from django.contrib.auth.hashers import make_password
from decimal import Decimal
import secrets


def create_initial_data(apps, schema_editor):

    print("\n" + "="*70)
    print("🏨  HOTEL MANTA REAL — SISTEMA DE FIDELIZACIÓN")
    print("    Inicialización completa del entorno de demostración")
    print("="*70)

    # ── Obtener modelos ──────────────────────────────────────────────────────
    Usuario              = apps.get_model('core', 'Usuario')
    Cliente              = apps.get_model('core', 'Cliente')
    TarjetaFidelidad     = apps.get_model('core', 'TarjetaFidelidad')
    ConfigFidelidad      = apps.get_model('core', 'ConfigFidelidad')
    Bono                 = apps.get_model('core', 'Bono')
    BeneficioNivel       = apps.get_model('core', 'BeneficioNivel')
    ReglaBeneficio       = apps.get_model('core', 'ReglaBeneficio')
    CategoriaHabitacion  = apps.get_model('core', 'CategoriaHabitacion')
    Habitacion           = apps.get_model('core', 'Habitacion')
    MetodoPago           = apps.get_model('core', 'MetodoPago')
    AcumulacionPuntos    = apps.get_model('core', 'AcumulacionPuntos')
    PromocionInstantanea = apps.get_model('core', 'PromocionInstantanea')
    Notificacion         = apps.get_model('core', 'Notificacion')
    Reserva              = apps.get_model('core', 'Reserva')
    Pago                 = apps.get_model('core', 'Pago')
    DetallePago          = apps.get_model('core', 'DetallePago')
    EmailVerification    = apps.get_model('core', 'EmailVerification')

    ahora       = timezone.now()
    hoy         = ahora.date()
    anio_actual = ahora.year

    # =========================================================================
    # PASO 1 — USUARIOS DE STAFF
    # =========================================================================
    print("\n" + "-"*70)
    print("👤  PASO 1: Usuarios de staff")
    print("-"*70)

    def crear_usuario_staff(email, nombre, password, rol, is_superuser=False):
        try:
            u = Usuario.objects.get(email=email)
            print(f"   ℹ️  {email} ya existe")
        except Usuario.DoesNotExist:
            u = Usuario.objects.create(
                email=email,
                nombre=nombre,
                password=make_password(password),
                rol=rol,
                is_staff=True,
                is_superuser=is_superuser,
                is_active=True,
            )
            print(f"   ✅ {email}  /  {password}  [{rol}]")
        return u

    u_admin = crear_usuario_staff(
        'admin@hotelmantareal.com.ec',
        'Hotel Manta Real — Administración',
        '1234',
        'Administrador',
        is_superuser=True,
    )
    crear_usuario_staff(
        'recepcion@hotelmantareal.com.ec',
        'Recepción Principal',
        '1234',
        'Recepcionista',
    )

    # =========================================================================
    # PASO 2 — CONFIGURACIÓN DE FIDELIZACIÓN
    # =========================================================================
    # Diseño favorable al hotel:
    # • 10 pts por $1 gastado  → generoso para incentivar inscripción y datos
    # • 1 pto = $0.005 en canje → el hotel devuelve solo 0.5 % del ingreso
    # • Canjear 1 noche Estándar ($65) requiere 13 000 pts = $1 300 gastados
    # • Bronce y Plata son los niveles con más clientes → descuento mínimo o cero
    # • Platino es casi inalcanzable para turista casual ($4 500+ historial)
    # =========================================================================
    print("\n" + "-"*70)
    print("💰  PASO 2: Configuración de fidelización")
    print("-"*70)

    config, created = ConfigFidelidad.objects.get_or_create(
        id=1,
        defaults={
            'porc_ganancia':    Decimal('10.00'),
            'valor_punto':      Decimal('0.0050'),
            'moneda':           'USD',
            'dias_inactividad': 365,
            'pts_plata':        5000,
            'pts_oro':          20000,
            'pts_platino':      45000,
            'usuario_modificador_id': u_admin,
            'activa':           True,
        }
    )
    if created:
        print("   ✅ Config creada")
        print("      • $1 gastado → 10 puntos  |  1 000 pts → $5.00 en canje")
        print("      • El hotel devuelve ≈ 0.5 % del ingreso en valor de canje ✔")
        print("      • Bronce: $0–$499  |  Plata: $500–$1 999  |  Oro: $2 000–$4 499  |  Platino: $4 500+")
    else:
        print("   ℹ️  Config ya existe")

    # =========================================================================
    # PASO 3 — BONO DE BIENVENIDA (único)
    # =========================================================================
    print("\n" + "-"*70)
    print("🎁  PASO 3: Bono de bienvenida")
    print("-"*70)

    bono_bienvenida, created = Bono.objects.get_or_create(
        nombre='Bono de Bienvenida al Programa',
        tipo='Bienvenida',
        defaults={
            'valor_puntos':  Decimal('500.00'),
            'fecha_inicio':  hoy,
            'fecha_fin':     hoy + timedelta(days=730),
            'config_id':     config,
            'estado':        'Activo',
            'usos_maximos':  None,
            'usos_actuales': 0,
        }
    )
    print(f"   {'✅' if created else 'ℹ️ '} Bono Bienvenida: 500 pts (≈ $2.50 en canje)")

    # =========================================================================
    # PASO 4 — BENEFICIOS POR NIVEL
    # =========================================================================
    print("\n" + "-"*70)
    print("🏆  PASO 4: Beneficios por nivel")
    print("-"*70)

    beneficios_specs = [
        # ── BRONCE — valor percibido sin descuento real
        dict(nivel='Bronce', tipo='info', orden=1, activo=True, aplica_auto_reserva=False,
             nombre='WiFi premium gratuito',
             descripcion='Acceso ilimitado a WiFi de alta velocidad en toda la instalación del hotel.'),
        dict(nivel='Bronce', tipo='info', orden=2, activo=True, aplica_auto_reserva=False,
             nombre='Late check-out hasta las 13:00',
             descripcion='Salida extendida hasta las 13:00 sin cargo, sujeto a disponibilidad.'),
        dict(nivel='Bronce', tipo='info', orden=3, activo=True, aplica_auto_reserva=False,
             nombre='10 % OFF en Restaurante Mar Adentro',
             descripcion='Descuento exclusivo en consumo à la carte durante la estadía.'),

        # ── PLATA — descuento pequeño + amenidad condicionada
        dict(nivel='Plata', tipo='descuento_porcentaje', orden=1, activo=True, aplica_auto_reserva=True,
             nombre='5 % de descuento en habitación',
             descripcion='Descuento automático del 5 % en el costo de habitación al reservar directo.',
             valor_descuento=Decimal('5.00')),
        dict(nivel='Plata', tipo='amenidad', orden=2, activo=True, aplica_auto_reserva=True,
             nombre='Desayuno continental para 1 (estadías 2+ noches)',
             descripcion='Desayuno continental gratuito para 1 persona al reservar 2 o más noches consecutivas.'),
        dict(nivel='Plata', tipo='info', orden=3, activo=True, aplica_auto_reserva=False,
             nombre='Late check-out garantizado 14:00',
             descripcion='Salida garantizada hasta las 14:00 sin necesidad de solicitud previa.'),
        dict(nivel='Plata', tipo='info', orden=4, activo=True, aplica_auto_reserva=False,
             nombre='15 % OFF en Spa Pacífico',
             descripcion='Descuento en todos los servicios del spa: masajes, tratamientos faciales y sauna.'),

        # ── ORO — descuento real + amenidades de valor
        dict(nivel='Oro', tipo='descuento_porcentaje', orden=1, activo=True, aplica_auto_reserva=True,
             nombre='10 % de descuento en habitación',
             descripcion='Descuento automático del 10 % en el costo de habitación al reservar directo.',
             valor_descuento=Decimal('10.00')),
        dict(nivel='Oro', tipo='amenidad', orden=2, activo=True, aplica_auto_reserva=True,
             nombre='Desayuno buffet para 2 personas incluido',
             descripcion='Desayuno buffet completo para 2 personas durante toda la estadía en el Restaurante Mar Adentro.'),
        dict(nivel='Oro', tipo='amenidad', orden=3, activo=True, aplica_auto_reserva=False,
             nombre='Upgrade garantizado a categoría superior',
             descripcion='Mejora automática a la categoría inmediatamente superior en check-in, garantizada.'),
        dict(nivel='Oro', tipo='info', orden=4, activo=True, aplica_auto_reserva=False,
             nombre='Acceso VIP pool deck privado',
             descripcion='Acceso exclusivo al deck con tumbonas reservadas y servicio de bebidas 10:00–18:00.'),
        dict(nivel='Oro', tipo='info', orden=5, activo=True, aplica_auto_reserva=False,
             nombre='Early check-in desde las 11:00',
             descripcion='Check-in anticipado garantizado desde las 11:00, sin cargo adicional.'),

        # ── PLATINO — élite, máximo valor
        dict(nivel='Platino', tipo='descuento_porcentaje', orden=1, activo=True, aplica_auto_reserva=True,
             nombre='15 % de descuento en habitación',
             descripcion='Descuento automático del 15 % en el costo de habitación al reservar directo.',
             valor_descuento=Decimal('15.00')),
        dict(nivel='Platino', tipo='amenidad', orden=2, activo=True, aplica_auto_reserva=False,
             nombre='Upgrade a Suite Junior (3+ noches)',
             descripcion='Mejora automática a Suite Junior en reservas de 3 o más noches consecutivas.'),
        dict(nivel='Platino', tipo='amenidad', orden=3, activo=True, aplica_auto_reserva=True,
             nombre='Media pensión (desayuno + cena)',
             descripcion='Desayuno buffet y cena en el Restaurante Mar Adentro para todos los huéspedes de la reserva.'),
        dict(nivel='Platino', tipo='info', orden=4, activo=True, aplica_auto_reserva=False,
             nombre='Transfer aeropuerto El Ariari ida y vuelta',
             descripcion='Traslado privado sin costo desde/hacia el Aeropuerto Eloy Alfaro de Manta.'),
        dict(nivel='Platino', tipo='info', orden=5, activo=True, aplica_auto_reserva=False,
             nombre='Butler personal 24/7 + botella de bienvenida',
             descripcion='Asistente personal dedicado y botella de vino o champán en habitación al llegar.'),
    ]

    beneficios_map = {}
    cnt_b = 0
    for spec in beneficios_specs:
        b, created = BeneficioNivel.objects.get_or_create(
            nivel=spec['nivel'], nombre=spec['nombre'], defaults=spec
        )
        beneficios_map[f"{spec['nivel']}_{spec['nombre']}"] = b
        if created:
            cnt_b += 1
    print(f"   ✅ {cnt_b} beneficios creados ({len(beneficios_specs)} en total)")

    # Reglas de beneficio
    reglas_specs = [
        dict(key='Plata_Desayuno continental para 1 (estadías 2+ noches)',
             tipo_regla='num_noches', operador='>=', valor_min=Decimal('2.00')),
        dict(key='Platino_Upgrade a Suite Junior (3+ noches)',
             tipo_regla='num_noches', operador='>=', valor_min=Decimal('3.00')),
    ]
    for rs in reglas_specs:
        b_obj = beneficios_map.get(rs['key'])
        if b_obj:
            r, created = ReglaBeneficio.objects.get_or_create(
                beneficio_nivel_id=b_obj,
                tipo_regla=rs['tipo_regla'],
                defaults=dict(operador=rs['operador'], valor_minimo=rs['valor_min'],
                              activo=True, orden=1)
            )
            if created:
                print(f"   📋 Regla → {rs['key'].split('_',1)[1][:50]} [{rs['tipo_regla']} {rs['operador']} {rs['valor_min']}]")

    # =========================================================================
    # PASO 5 — CATEGORÍAS Y HABITACIONES
    # =========================================================================
    print("\n" + "-"*70)
    print("🏠  PASO 5: Categorías y habitaciones")
    print("-"*70)

    cats_specs = [
        dict(nombre='Estándar',           capacidad=2, puntos_noche=13000, activo=True, orden=1,
             descripcion='Cama matrimonial o twin, AC, TV 43", baño privado y vista al jardín interior.'),
        dict(nombre='Superior Vista Mar', capacidad=2, puntos_noche=19000, activo=True, orden=2,
             descripcion='Cama king, vista panorámica al Pacífico, minibar, amenities premium y balcón privado.'),
        dict(nombre='Familiar',           capacidad=5, puntos_noche=26000, activo=True, orden=3,
             descripcion='Cama king + 2 camas individuales, 2 baños, sala de estar y frigobar.'),
        dict(nombre='Suite Junior',       capacidad=2, puntos_noche=37000, activo=True, orden=4,
             descripcion='Sala independiente, jacuzzi, terraza vista al mar y servicio de mayordomía.'),
        dict(nombre='Suite Presidencial', capacidad=4, puntos_noche=64000, activo=True, orden=5,
             descripcion='Suite de dos ambientes, terraza privada, jacuzzi exterior, cocina y butler 24/7.'),
    ]

    cats = {}
    for cs in cats_specs:
        cat, created = CategoriaHabitacion.objects.get_or_create(nombre=cs['nombre'], defaults=cs)
        cats[cs['nombre']] = cat
        print(f"   {'✅' if created else 'ℹ️ '} {cs['nombre']}")

    # (numero, categoria, precio, estado, mascotas, accesible)
    habs_data = [
        ('101', 'Estándar',           Decimal('65.00'),  'Disponible',    False, True ),
        ('102', 'Estándar',           Decimal('65.00'),  'Disponible',    False, False),
        ('103', 'Estándar',           Decimal('65.00'),  'Disponible',    False, False),
        ('104', 'Estándar',           Decimal('65.00'),  'Ocupada',       False, False),
        ('105', 'Estándar',           Decimal('65.00'),  'Limpieza',      False, False),
        ('106', 'Estándar',           Decimal('68.00'),  'Disponible',    True,  False),
        ('201', 'Superior Vista Mar', Decimal('95.00'),  'Disponible',    False, False),
        ('202', 'Superior Vista Mar', Decimal('95.00'),  'Disponible',    False, False),
        ('203', 'Superior Vista Mar', Decimal('95.00'),  'Ocupada',       False, False),
        ('204', 'Superior Vista Mar', Decimal('98.00'),  'Disponible',    False, False),
        ('205', 'Superior Vista Mar', Decimal('95.00'),  'Disponible',    False, False),
        ('301', 'Familiar',           Decimal('130.00'), 'Disponible',    False, False),
        ('302', 'Familiar',           Decimal('130.00'), 'Disponible',    False, False),
        ('303', 'Familiar',           Decimal('135.00'), 'Ocupada',       False, False),
        ('401', 'Suite Junior',       Decimal('185.00'), 'Disponible',    False, False),
        ('402', 'Suite Junior',       Decimal('185.00'), 'Disponible',    False, False),
        ('403', 'Suite Junior',       Decimal('190.00'), 'Mantenimiento', False, False),
        ('501', 'Suite Presidencial', Decimal('320.00'), 'Disponible',    False, False),
        ('502', 'Suite Presidencial', Decimal('320.00'), 'Disponible',    False, False),
    ]

    habs = {}
    cnt_h = 0
    for numero, cat_nombre, precio, estado, mascotas, accesible in habs_data:
        h, created = Habitacion.objects.get_or_create(
            numero=numero,
            defaults=dict(
                categoria_id=cats[cat_nombre],
                precio_noche=precio,
                estado=estado,
                permite_mascotas=mascotas,
                solo_no_fumadores=True,
                accesible=accesible,
            )
        )
        habs[numero] = h
        if created:
            cnt_h += 1
    print(f"   ✅ {cnt_h} habitaciones creadas  (6 Estándar | 5 Superior | 3 Familiar | 3 Suite Jr | 2 Suite Pres)")

    # =========================================================================
    # PASO 6 — MÉTODOS DE PAGO
    # =========================================================================
    print("\n" + "-"*70)
    print("💳  PASO 6: Métodos de pago")
    print("-"*70)

    metodos_specs = [
        dict(nombre='Tarjeta de Crédito/Débito',
             descripcion='Visa, Mastercard, American Express — procesado por Stripe',
             activo=True, requiere_referencia=False, orden=1),
        dict(nombre='PayPal',
             descripcion='Pago mediante cuenta PayPal o tarjeta a través de PayPal',
             activo=True, requiere_referencia=True, orden=2),
        dict(nombre='Efectivo',
             descripcion='Pago en dólares americanos en recepción del hotel',
             activo=True, requiere_referencia=False, orden=3),
    ]
    metodos = {}
    for ms in metodos_specs:
        m, created = MetodoPago.objects.get_or_create(nombre=ms['nombre'], defaults=ms)
        metodos[ms['nombre']] = m
        print(f"   {'✅' if created else 'ℹ️ '} {ms['nombre']}")

    # =========================================================================
    # PASO 7 — CLIENTES DE PRUEBA (is_active=True, email verificado)
    # =========================================================================
    print("\n" + "-"*70)
    print("👥  PASO 7: Clientes de prueba")
    print("-"*70)

    clientes_specs = [
        dict(
            email='andres.bermeo@comercial-bermeo.com',
            nombre_u='Andrés Bermeo Salas', pw='cliente1234',
            cli=dict(nombre='Andrés', apellido='Bermeo Salas',
                     genero='Masculino', nacionalidad='Ecuatoriano',
                     fecha_nacimiento=date(1978, 11, 28),
                     telefono='+593994567890',
                     direccion='Urdesa Central, Guayaquil, Guayas',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('17600.00'), estatus=Decimal('17600.00'),
                         nivel='Plata', ganados=Decimal('19100.00'), canjeados=Decimal('1500.00')),
            desc='Plata — a 2 400 pts de Oro, viajero de negocios',
        ),
        dict(
            email='carolina.intriago@intriago-law.ec',
            nombre_u='Carolina Intriago Bravo', pw='cliente1234',
            cli=dict(nombre='Carolina', apellido='Intriago Bravo',
                     genero='Femenino', nacionalidad='Ecuatoriana',
                     fecha_nacimiento=date(1975, 6, 5),
                     telefono='+593987654321',
                     direccion='González Suárez N37, Quito, Pichincha',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('28900.00'), estatus=Decimal('28900.00'),
                         nivel='Oro', ganados=Decimal('36400.00'), canjeados=Decimal('7500.00')),
            desc='Oro — cliente empresarial frecuente',
        ),
        dict(
            email='patricio.vera@veragrupo.com.ec',
            nombre_u='Patricio Vera Medina', pw='cliente1234',
            cli=dict(nombre='Patricio', apellido='Vera Medina',
                     genero='Masculino', nacionalidad='Ecuatoriano',
                     fecha_nacimiento=date(1968, 3, 19),
                     telefono='+593996677889',
                     direccion='Urbanización La Puntilla, Samborondón, Guayas',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('54200.00'), estatus=Decimal('54200.00'),
                         nivel='Platino', ganados=Decimal('71700.00'), canjeados=Decimal('17500.00')),
            desc='Platino — mejor cliente del hotel (empresario)',
        ),
        dict(
            email='miguel.ospina@gmail.com',
            nombre_u='Miguel Ospina Vargas', pw='cliente1234',
            cli=dict(nombre='Miguel', apellido='Ospina Vargas',
                     genero='Masculino', nacionalidad='Colombiano',
                     fecha_nacimiento=date(1995, 8, 19),
                     telefono='+573142345678',
                     direccion='El Poblado, Medellín, Colombia',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('2300.00'), estatus=Decimal('2300.00'),
                         nivel='Bronce', ganados=Decimal('2300.00'), canjeados=Decimal('0.00')),
            desc='Bronce — turista nuevo, puntos de bienvenida por expirar',
        ),
        dict(
            email='diana.pacheco@uee.edu.ec',
            nombre_u='Diana Pacheco Loor', pw='cliente1234',
            cli=dict(nombre='Diana', apellido='Pacheco Loor',
                     genero='Femenino', nacionalidad='Ecuatoriana',
                     fecha_nacimiento=date(1997, 12, 3),
                     telefono='+593993344556',
                     direccion='Barrio San Mateo, Manta, Manabí',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('4650.00'), estatus=Decimal('4650.00'),
                         nivel='Bronce', ganados=Decimal('4650.00'), canjeados=Decimal('0.00')),
            desc='Bronce — a solo 350 pts de Plata (caso upgrade inminente)',
        ),
        dict(
            email='roberto.moran@constructora-manta.com',
            nombre_u='Roberto Morán Cedeño', pw='cliente1234',
            cli=dict(nombre='Roberto', apellido='Morán Cedeño',
                     genero='Masculino', nacionalidad='Ecuatoriano',
                     fecha_nacimiento=date(1985, 4, 30),
                     telefono='+593992233445',
                     direccion='Ciudadela Madrid, Manta, Manabí',
                     tiene_fidelizacion=True),
            tarjeta=dict(saldo=Decimal('7400.00'), estatus=Decimal('7400.00'),
                         nivel='Plata', ganados=Decimal('8900.00'), canjeados=Decimal('1500.00')),
            desc='Plata — cliente local frecuente con reserva activa',
        ),
        dict(
            email='lucia.cepeda@hotmail.com',
            nombre_u='Lucía Cepeda Reyes', pw='cliente1234',
            cli=dict(nombre='Lucía', apellido='Cepeda Reyes',
                     genero='Femenino', nacionalidad='Ecuatoriana',
                     fecha_nacimiento=date(2000, 1, 22),
                     telefono='+593998765432',
                     direccion='Tarqui, Manta, Manabí',
                     tiene_fidelizacion=False),
            tarjeta=None,
            desc='Sin fidelización — puede activar desde la app',
        ),
    ]

    u_map = {}
    c_map = {}
    t_map = {}

    for spec in clientes_specs:
        email = spec['email']

        # Usuario
        try:
            u = Usuario.objects.get(email=email)
        except Usuario.DoesNotExist:
            u = Usuario.objects.create(
                email=email,
                nombre=spec['nombre_u'],
                password=make_password(spec['pw']),
                rol='Cliente',
                is_staff=False,
                is_superuser=False,
                is_active=True,
            )
            EmailVerification.objects.create(
                usuario_id=u,
                token=secrets.token_urlsafe(32),
                expires_at=ahora + timedelta(hours=24),
                verified=True,
                verified_at=ahora,
            )
        u_map[email] = u

        # Cliente
        cli_data = dict(spec['cli'])
        cli_data['email'] = email
        cli_data['usuario_id'] = u

        try:
            c = Cliente.objects.get(email=email)
            print(f"   ℹ️  {cli_data['nombre']} {cli_data['apellido']} ya existe")
        except Cliente.DoesNotExist:
            c = Cliente.objects.create(**cli_data)
            print(f"   ✅ {cli_data['nombre']} {cli_data['apellido']} — {spec['desc']}")

            if cli_data['tiene_fidelizacion'] and spec['tarjeta']:
                td = spec['tarjeta']
                tarjeta = TarjetaFidelidad.objects.create(
                    cliente_id=c,
                    config_id=config,
                    saldo_puntos=td['saldo'],
                    puntos_estatus=td['estatus'],
                    puntos_totales_ganados=td['ganados'],
                    puntos_totales_canjeados=td['canjeados'],
                    anio_estatus=anio_actual,
                    nivel=td['nivel'],
                    estado='Activa',
                )
                t_map[email] = tarjeta

                # Bono de bienvenida histórico
                AcumulacionPuntos.objects.create(
                    tarjeta_id=tarjeta,
                    puntos=Decimal('500.00'),
                    monto_base=Decimal('0.00'),
                    porcentaje=Decimal('0.00'),
                    fecha_asignacion=ahora - timedelta(days=180),
                    fecha_expiracion=hoy + timedelta(days=185),
                    descripcion='Bono de Bienvenida al Programa',
                    tipo='bono',
                )

                # Acumulación por estadías previas
                pts_reservas = td['ganados'] - Decimal('500.00')
                if pts_reservas > 0:
                    AcumulacionPuntos.objects.create(
                        tarjeta_id=tarjeta,
                        puntos=pts_reservas,
                        monto_base=(pts_reservas / Decimal('10.00')),
                        porcentaje=Decimal('10.00'),
                        fecha_asignacion=ahora - timedelta(days=90),
                        fecha_expiracion=hoy + timedelta(days=275),
                        descripcion='Acumulación por estadías anteriores',
                        tipo='ganancia',
                    )

                if td['canjeados'] > 0:
                    AcumulacionPuntos.objects.create(
                        tarjeta_id=tarjeta,
                        puntos=-td['canjeados'],
                        monto_base=Decimal('0.00'),
                        porcentaje=Decimal('0.00'),
                        fecha_asignacion=ahora - timedelta(days=45),
                        fecha_expiracion=hoy + timedelta(days=320),
                        descripcion='Canje por descuento en estadía anterior',
                        tipo='canje',
                    )

        c_map[email] = c

    # =========================================================================
    # PASO 8 — RESERVAS ACTIVAS
    # =========================================================================
    print("\n" + "-"*70)
    print("📅  PASO 8: Reservas")
    print("-"*70)

    def reservar(cliente, habitacion, d_in, d_out, desc_pct, usr, notas=None, estado='Confirmada'):
        fe = hoy + timedelta(days=d_in)
        fs = hoy + timedelta(days=d_out)
        noches = (fs - fe).days
        costo_hab = habitacion.precio_noche * noches
        descuento = (costo_hab * Decimal(str(desc_pct)) / 100).quantize(Decimal('0.01'))
        total = max(costo_hab - descuento, Decimal('0.00'))
        r, created = Reserva.objects.get_or_create(
            cliente_id=cliente,
            habitacion_id=habitacion,
            fecha_entrada=fe,
            fecha_salida=fs,
            defaults=dict(
                usuario_creador_id=usr,
                costo_habitacion=costo_hab,
                descuento=descuento,
                costo_total=total,
                num_adultos=2,
                num_ninos=0,
                estado=estado,
                viaja_con_mascotas=False,
                requiere_accesibilidad=False,
                notas_cliente=notas,
            )
        )
        return r, created

    reservas = {}

    andres   = c_map.get('andres.bermeo@comercial-bermeo.com')
    carolina = c_map.get('carolina.intriago@intriago-law.ec')
    patricio = c_map.get('patricio.vera@veragrupo.com.ec')
    miguel   = c_map.get('miguel.ospina@gmail.com')
    diana    = c_map.get('diana.pacheco@uee.edu.ec')
    roberto  = c_map.get('roberto.moran@constructora-manta.com')

    u_andres   = u_map.get('andres.bermeo@comercial-bermeo.com')
    u_carolina = u_map.get('carolina.intriago@intriago-law.ec')
    u_patricio = u_map.get('patricio.vera@veragrupo.com.ec')
    u_miguel   = u_map.get('miguel.ospina@gmail.com')
    u_diana    = u_map.get('diana.pacheco@uee.edu.ec')
    u_roberto  = u_map.get('roberto.moran@constructora-manta.com')

    if andres:
        r, c = reservar(andres, habs['201'], 8, 11, 5, u_andres,
                        notas='Viaje de negocios. Factura a nombre de Comercial Bermeo S.A.')
        reservas['andres_sup'] = r
        if c: print(f"   ✅ Andrés → 201 Superior, 3 noches, 5 % desc — ${r.costo_total:.2f}")

        r2, c2 = reservar(andres, habs['202'], 40, 42, 5, u_andres)
        if c2: print(f"   ✅ Andrés → 202 Superior, 2 noches (futura) — ${r2.costo_total:.2f}")

    if carolina:
        r, c = reservar(carolina, habs['401'], 5, 8, 10, u_carolina,
                        notas='Viaje de negocios, acceso a sala de reuniones.')
        reservas['carolina_suite'] = r
        if c: print(f"   ✅ Carolina → 401 Suite Junior, 3 noches, 10 % desc — ${r.costo_total:.2f}")

    if patricio:
        r, c = reservar(patricio, habs['501'], 2, 6, 15, u_patricio,
                        notas='Aniversario de bodas. Solicito decoración romántica y flores blancas.')
        reservas['patricio_pres'] = r
        if c: print(f"   ✅ Patricio → 501 Suite Presidencial, 4 noches, 15 % desc — ${r.costo_total:.2f}")

    if miguel:
        r, c = reservar(miguel, habs['102'], 18, 21, 0, u_miguel)
        reservas['miguel_std'] = r
        if c: print(f"   ✅ Miguel → 102 Estándar, 3 noches, sin desc — ${r.costo_total:.2f}")

    if roberto:
        r, c = reservar(roberto, habs['301'], 6, 9, 5, u_roberto,
                        notas='Familia con 2 niños pequeños.')
        reservas['roberto_fam'] = r
        if c: print(f"   ✅ Roberto → 301 Familiar, 3 noches, 5 % desc — ${r.costo_total:.2f}")

    if diana:
        r, c = reservar(diana, habs['103'], 12, 13, 0, u_diana)
        reservas['diana_std'] = r
        if c: print(f"   ✅ Diana → 103 Estándar, 1 noche, sin desc — ${r.costo_total:.2f}")

    # =========================================================================
    # PASO 9 — PAGOS CONFIRMADOS
    # =========================================================================
    print("\n" + "-"*70)
    print("💰  PASO 9: Pagos y acumulación de puntos")
    print("-"*70)

    def confirmar_pago(reserva, metodo_nombre, referencia=None):
        pago, created = Pago.objects.get_or_create(
            reserva_id=reserva,
            defaults=dict(
                monto=reserva.costo_total,
                estado='Pagado',
                referencia_externa=referencia,
                moneda='USD',
                tipo_cambio=Decimal('1.00'),
            )
        )
        if created:
            DetallePago.objects.create(
                pago_id=pago,
                metodo_id=metodos[metodo_nombre],
                monto_parcial=reserva.costo_total,
            )
            # Signals no corren en migrations, acumulamos manualmente
            cliente = reserva.cliente_id
            if cliente.tiene_fidelizacion and cliente.email in t_map:
                tarjeta = t_map[cliente.email]
                pts = (reserva.costo_total * Decimal('10.00') / 100).quantize(Decimal('0.01'))
                AcumulacionPuntos.objects.create(
                    tarjeta_id=tarjeta,
                    puntos=pts,
                    monto_base=reserva.costo_total,
                    porcentaje=Decimal('10.00'),
                    fecha_asignacion=ahora,
                    fecha_expiracion=hoy + timedelta(days=365),
                    descripcion=f'Puntos por Reserva #{reserva.id}',
                    tipo='ganancia',
                    reserva_id=reserva,
                )
                tarjeta.saldo_puntos           += pts
                tarjeta.puntos_estatus         += pts
                tarjeta.puntos_totales_ganados += pts
                tarjeta.save()
            print(f"   ✅ {cliente.nombre}: ${pago.monto} vía {metodo_nombre}")
        return pago, created

    if reservas.get('patricio_pres'):
        confirmar_pago(reservas['patricio_pres'], 'Tarjeta de Crédito/Débito', 'TXN-PAT-2025-001')
    if reservas.get('carolina_suite'):
        confirmar_pago(reservas['carolina_suite'], 'PayPal', 'PAYPAL-CAR-2025-001')
    if reservas.get('miguel_std'):
        confirmar_pago(reservas['miguel_std'], 'Efectivo')

    # =========================================================================
    # PASO 10 — PROMOCIONES (6 casos)
    # =========================================================================
    print("\n" + "-"*70)
    print("🔥  PASO 10: Promociones instantáneas (6 casos)")
    print("-"*70)

    def mk_promo(titulo, defaults):
        p, created = PromocionInstantanea.objects.get_or_create(titulo=titulo, defaults=defaults)
        if created:
            print(f"   ✅ {titulo}")
        return p

    # CASO 1 — Global, Estándar, fin de semana
    p1 = mk_promo('🌊 Weekend Escape: 20 % OFF Estándar', dict(
        descripcion='¡Escápate a Manta este fin de semana! 20 % de descuento en habitaciones Estándar. Sin mínimo de noches.',
        nivel_requerido=None, habitacion_id=None, categoria_id=cats['Estándar'],
        tipo_beneficio='descuento_porcentaje', valor_beneficio=Decimal('20.00'),
        descripcion_beneficio='20 % de descuento en habitaciones Estándar',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=10),
        usos_maximos=25, usos_actuales=8, uso_por_cliente=1,
        mostrar_en_web=True, prioridad=90, ubicacion_web='banner_principal',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # CASO 2 — Upgrade exclusivo Plata+
    p2 = mk_promo('⭐ Upgrade Exclusivo Plata+: Estándar → Superior', dict(
        descripcion='Solo para miembros Plata y Oro: reserva una Estándar y disfruta Superior Vista Mar sin cargo adicional.',
        nivel_requerido='Plata', habitacion_id=None, categoria_id=None,
        tipo_beneficio='upgrade', valor_beneficio=Decimal('0.00'),
        descripcion_beneficio='Upgrade gratuito: Estándar → Superior Vista Mar',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=30),
        usos_maximos=10, usos_actuales=3, uso_por_cliente=1,
        mostrar_en_web=True, prioridad=80, ubicacion_web='popup',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # CASO 3 — Flash 30 % OFF Suite Presidencial 501 (aniversario, 5 cupos)
    p3 = mk_promo('🎂 15° Aniversario: 30 % OFF Suite Presidencial', dict(
        descripcion='¡Celebramos 15 años en la costa manabita! Solo esta semana: 30 % de descuento en Suite Presidencial 501. Primeros 5 clientes.',
        nivel_requerido=None, habitacion_id=habs['501'], categoria_id=None,
        tipo_beneficio='descuento_porcentaje', valor_beneficio=Decimal('30.00'),
        descripcion_beneficio='30 % de descuento en Suite Presidencial 501',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=7),
        usos_maximos=5, usos_actuales=2, uso_por_cliente=1,
        mostrar_en_web=True, prioridad=100, ubicacion_web='banner_principal',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # CASO 4 — Puntos dobles exclusivo Bronce
    p4 = mk_promo('🚀 Puntos x2 para Miembros Bronce', dict(
        descripcion='¡Acelera tu camino al nivel Plata! Miembros Bronce ganan el doble de puntos en su próxima reserva.',
        nivel_requerido='Bronce', habitacion_id=None, categoria_id=None,
        tipo_beneficio='puntos_extra', valor_beneficio=Decimal('10.00'),
        descripcion_beneficio='Acumulación doble: 20 % de puntos en esta reserva',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=21),
        usos_maximos=60, usos_actuales=14, uso_por_cliente=1,
        mostrar_en_web=True, prioridad=70, ubicacion_web='popup',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # CASO 5 — 15 % OFF Familiar, temporada escolar, 2 usos/cliente
    p5 = mk_promo('👨‍👩‍👧‍👦 Escapada Familiar: 15 % OFF Habitación Familiar', dict(
        descripcion='Vacaciones escolares en la costa manabita. 15 % de descuento en habitaciones Familiares.',
        nivel_requerido=None, habitacion_id=None, categoria_id=cats['Familiar'],
        tipo_beneficio='descuento_porcentaje', valor_beneficio=Decimal('15.00'),
        descripcion_beneficio='15 % de descuento en habitaciones Familiares',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=45),
        usos_maximos=30, usos_actuales=7, uso_por_cliente=2,
        mostrar_en_web=True, prioridad=75, ubicacion_web='banner_principal',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # CASO 6 — Amenidad VIP cena romántica, exclusivo Platino
    p6 = mk_promo('🌹 Platino VIP: Cena Romántica en Terraza (sin costo)', dict(
        descripcion='Exclusivo Platino: reserva cualquier suite y disfruta una cena romántica para 2 en nuestra terraza panorámica con vista al Pacífico.',
        nivel_requerido='Platino', habitacion_id=None, categoria_id=None,
        tipo_beneficio='amenidad', valor_beneficio=Decimal('0.00'),
        descripcion_beneficio='Cena romántica para 2 en terraza panorámica',
        fecha_inicio=ahora, fecha_fin=ahora + timedelta(days=60),
        usos_maximos=15, usos_actuales=4, uso_por_cliente=1,
        mostrar_en_web=True, prioridad=95, ubicacion_web='popup',
        estado='Activa', usuario_creador_id=u_admin,
    ))

    # =========================================================================
    # PASO 11 — NOTIFICACIONES REALISTAS
    # =========================================================================
    print("\n" + "-"*70)
    print("🔔  PASO 11: Notificaciones")
    print("-"*70)

    def notif(cli_obj, tipo, titulo, mensaje, icono, prioridad,
              at=None, au=None, promo=None, res=None, exp=None, leida=False):
        n, created = Notificacion.objects.get_or_create(
            cliente_id=cli_obj, tipo=tipo, titulo=titulo,
            defaults=dict(
                mensaje=mensaje, icono=icono, prioridad=prioridad,
                leida=leida,
                accion_texto=at, accion_url=au,
                promocion_id=promo, reserva_id=res,
                expira_en=exp,
            )
        )
        return 1 if created else 0

    cnt_n = 0

    # — Andrés (Plata cerca de Oro) —
    if andres:
        cnt_n += notif(andres, 'beneficio_ganado',
            '🎁 5 % de descuento aplicado',
            'Tu nivel Plata te ha dado un descuento automático en la reserva de habitación 201. ¡Sigue acumulando!',
            '🎁', 'Normal', 'Ver mi reserva', '/mis-reservas',
            res=reservas.get('andres_sup'), leida=True)
        cnt_n += notif(andres, 'nivel_upgrade',
            '📈 ¡A solo 2 400 pts del nivel Oro!',
            'Con tu próxima reserva podrías alcanzar Oro y obtener 10 % de descuento + desayuno buffet para 2. ¡Casi llegas!',
            '🏅', 'Alta', 'Ver mis beneficios', '/fidelizacion')
        cnt_n += notif(andres, 'pago_recibido',
            '💰 Pago confirmado — reserva próxima',
            'Tu reserva en 201 está confirmada y pagada. Saldo de puntos actualizado.',
            '💰', 'Normal', 'Ver reserva', '/mis-reservas',
            res=reservas.get('andres_sup'), leida=True)

    # — Carolina (Oro) —
    if carolina:
        cnt_n += notif(carolina, 'beneficio_ganado',
            '⬆️ Upgrade garantizado en check-in',
            'Como miembro Oro, tu habitación 401 tiene upgrade garantizado a la categoría superior disponible. Confírmalo al llegar.',
            '⬆️', 'Alta', 'Ver beneficios Oro', '/fidelizacion', leida=True)
        cnt_n += notif(carolina, 'beneficio_ganado',
            '🍳 Desayuno buffet para 2 incluido',
            'Tu nivel Oro incluye desayuno buffet completo para 2 personas cada mañana en el Restaurante Mar Adentro.',
            '🍳', 'Normal', 'Ver mi reserva', '/mis-reservas',
            res=reservas.get('carolina_suite'))

    # — Patricio (Platino) —
    if patricio:
        cnt_n += notif(patricio, 'beneficio_ganado',
            '🌹 Cena romántica en terraza confirmada',
            'Tu beneficio Platino está activo: cena romántica para 2 en la terraza panorámica incluida. Coordinaremos al hacer check-in.',
            '🌹', 'Alta', 'Ver detalles', '/fidelizacion', promo=p6)
        cnt_n += notif(patricio, 'pago_recibido',
            '💎 Pago Platino — Suite Presidencial confirmado',
            'Tu pago de $1 088.00 (15 % desc) fue procesado. ¡Ganaste 10 880 puntos! Nuevo saldo estimado: 65 080 pts.',
            '💎', 'Alta', 'Ver mi estadía', '/mis-reservas',
            res=reservas.get('patricio_pres'))
        cnt_n += notif(patricio, 'beneficio_ganado',
            '🚗 Transfer aeropuerto disponible',
            'Como miembro Platino tienes traslado privado gratuito Aeropuerto Eloy Alfaro ↔ Hotel. Coordina con recepción.',
            '🚗', 'Normal', 'Coordinar transfer', '/fidelizacion')

    # — Miguel (Bronce, puntos por expirar) —
    if miguel:
        cnt_n += notif(miguel, 'puntos_por_expirar',
            '⚠️ Tus 500 pts de bienvenida expiran en 5 días',
            'Tienes 500 puntos que vencen el ' + (hoy + timedelta(days=5)).strftime('%d/%m/%Y') + '. Haz una reserva antes de esa fecha para no perderlos.',
            '⏰', 'Alta', 'Ver habitaciones', '/habitaciones',
            exp=ahora + timedelta(days=5))
        cnt_n += notif(miguel, 'promocion',
            '🚀 ¡Puntos dobles disponibles para ti!',
            'Como miembro Bronce puedes ganar el doble de puntos en tu próxima reserva. ¡Llega a Plata mucho más rápido!',
            '🚀', 'Normal', 'Aprovechar ahora', '/habitaciones',
            promo=p4, exp=ahora + timedelta(days=21))

    # — Roberto (Plata, reserva familiar) —
    if roberto:
        cnt_n += notif(roberto, 'reserva_confirmada',
            '✅ Reserva Familiar confirmada',
            'Tu reserva en hab. 301 del ' + (hoy + timedelta(days=6)).strftime('%d/%m') + ' al ' + (hoy + timedelta(days=9)).strftime('%d/%m') + ' está confirmada. ¡Buen viaje en familia!',
            '✅', 'Normal', 'Ver detalles', '/mis-reservas',
            res=reservas.get('roberto_fam'), leida=True)
        cnt_n += notif(roberto, 'beneficio_ganado',
            '🍳 Desayuno continental incluido (3 noches Plata)',
            'Al reservar 3 noches como miembro Plata, tienes desayuno continental para 1 persona incluido en el Restaurante Mar Adentro.',
            '🍳', 'Normal', 'Ver mi reserva', '/mis-reservas',
            res=reservas.get('roberto_fam'))

    # — Diana (Bronce casi Plata) —
    if diana:
        cnt_n += notif(diana, 'nivel_upgrade',
            '🥈 ¡Solo 350 pts para alcanzar Plata!',
            'Tras pagar tu próxima reserva ganarás ≈ 650 pts y subirás a Plata, desbloqueando 5 % de descuento + desayuno en futuras estadías.',
            '🥈', 'Alta', 'Ver mis beneficios', '/fidelizacion')
        cnt_n += notif(diana, 'promocion',
            '🚀 Puntos dobles — llega a Plata de golpe',
            'Activa la promo de puntos dobles para Bronce y sube al nivel Plata en una sola reserva.',
            '🚀', 'Normal', 'Ver promoción', '/habitaciones',
            promo=p4, exp=ahora + timedelta(days=21))

    # — GLOBALES —
    cnt_n += notif(None, 'promocion',
        '🎂 ¡15° Aniversario! 30 % OFF Suite Presidencial',
        'Celebramos 15 años en la costa manabita. Solo esta semana: 30 % de descuento en Suite Presidencial. ¡Solo 3 cupos!',
        '🎂', 'Alta', 'Reservar ahora', '/habitaciones',
        promo=p3, exp=ahora + timedelta(days=7))
    cnt_n += notif(None, 'promocion',
        '🌊 Weekend Escape: 20 % OFF Estándar',
        'Este fin de semana escápate a Manta. 20 % de descuento en habitaciones Estándar. ¡Quedan 17 cupos!',
        '🌊', 'Alta', 'Ver habitaciones', '/habitaciones',
        promo=p1, exp=ahora + timedelta(days=10))
    cnt_n += notif(None, 'promocion',
        '👨‍👩‍👧‍👦 Vacaciones Familiares: 15 % OFF Familiar',
        'Temporada escolar en la costa manabita. 15 % de descuento en habitaciones Familiares. Hasta 2 usos por cliente.',
        '👨‍👩‍👧‍👦', 'Normal', 'Ver disponibilidad', '/habitaciones',
        promo=p5, exp=ahora + timedelta(days=45))

    print(f"   ✅ {cnt_n} notificaciones creadas")

    # =========================================================================
    # RESUMEN FINAL
    # =========================================================================
    print("\n" + "="*70)
    print("✅  SISTEMA INICIALIZADO — HOTEL MANTA REAL")
    print("="*70)
    print(f"""
📊 ESTADÍSTICAS:
   Clientes           : {Cliente.objects.count()}
   Tarjetas activas   : {TarjetaFidelidad.objects.filter(estado='Activa').count()}
   Habitaciones       : {Habitacion.objects.count()}
   Reservas           : {Reserva.objects.count()}
   Pagos confirmados  : {Pago.objects.filter(estado='Pagado').count()}
   Beneficios activos : {BeneficioNivel.objects.filter(activo=True).count()}
   Promociones activas: {PromocionInstantanea.objects.filter(estado='Activa').count()}
   Notificaciones     : {Notificacion.objects.count()}

💡 LÓGICA DE FIDELIZACIÓN (favorable al hotel):
   $1 gastado → 10 puntos  |  1 000 pts → $5.00 en canje  (0.5 % del ingreso)
   Bronce  (mayoría) → sin descuento en habitación
   Plata   → 5 % desc — requiere ≈ $500 de historial
   Oro     → 10 % desc + desayuno buffet — requiere ≈ $2 000
   Platino → 15 % desc + media pensión — requiere ≈ $4 500 (élite real)
   Canjear 1 noche Estándar ($65) → 13 000 pts = $1 300 gastados ✔

🔐 CREDENCIALES:
   ADMIN       admin@hotelmantareal.com.ec          /  1234
   RECEPCIÓN   recepcion@hotelmantareal.com.ec      /  1234

   CLIENTES (password: cliente1234)
   andres.bermeo@comercial-bermeo.com    → Plata   (17 600 pts, cerca de Oro)
   carolina.intriago@intriago-law.ec     → Oro     (28 900 pts)
   patricio.vera@veragrupo.com.ec        → Platino (54 200 pts) ← mejor cliente
   miguel.ospina@gmail.com               → Bronce  ( 2 300 pts, puntos expiran ⚠️)
   diana.pacheco@uee.edu.ec              → Bronce  ( 4 650 pts, casi Plata)
   roberto.moran@constructora-manta.com  → Plata   ( 7 400 pts)
   lucia.cepeda@hotmail.com              → Sin fidelización

🎯 CASOS DE PROMOCIÓN ACTIVOS:
   1. Weekend Escape 20 % OFF Estándar          global  · 17 cupos restantes
   2. Upgrade Estándar→Superior (Plata+)        Plata+  ·  7 cupos restantes
   3. 30 % OFF Suite Presidencial (aniversario) global  ·  3 cupos · flash 7 d ⚡
   4. Puntos x2 para Bronce                     Bronce  · 46 cupos restantes
   5. 15 % OFF Familiar (temporada escolar)     global  · 23 cupos · 2/cliente
   6. Cena romántica gratis                     Platino · 11 cupos restantes

🔔 NOTIFICACIONES POR PERFIL:
   Andrés   → descuento ✓ | alerta Oro 📈 | pago confirmado ✓
   Carolina → upgrade ✓ | desayuno incluido ✓
   Patricio → cena romántica 🌹 | pago ✓ | transfer 🚗
   Miguel   → puntos expiran 5 días ⚠️ | puntos dobles disponibles
   Roberto  → reserva confirmada ✓ | desayuno ✓
   Diana    → alerta Plata ⚡ | puntos dobles disponibles
   GLOBAL   → 3 promociones visibles para todos
""")
    print("="*70)
    print("🎉  ¡Hotel Manta Real listo para demostración!")
    print("="*70 + "\n")


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(create_initial_data),
    ]