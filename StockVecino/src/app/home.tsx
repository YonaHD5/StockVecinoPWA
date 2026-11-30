import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { supabase } from '../../lib/supabase';

const CLOUDINARY_CLOUD_NAME = 'dbzdcqn4i';
const CLOUDINARY_UPLOAD_PRESET = 'stockvecino_pwa_preset';

interface ProductoTienda {
    id: string;
    codigo: string;
    nombre: string;
    marca: string;
    precio: number;
    stock: number;
    imagen: string;
}

interface UsuarioDB {
    id: string;
    email: string;
    nombre: string;
    perfil: string;
    activo?: boolean;
}

const mostrarAviso = (titulo: string, mensaje: string) => {
    if (Platform.OS === 'web') {
        window.alert(`${titulo}\n\n${mensaje}`);
    } else {
        Alert.alert(titulo, mensaje);
    }
};

export default function HomeScreen() {
    const [nombreUsuario, setNombreUsuario] = useState('');
    const [perfilUsuario, setPerfilUsuario] = useState<'Cliente' | 'Tendero'>('Cliente');
    const [cargandoPerfil, setCargandoPerfil] = useState(true);

    // Pestaña activa para el Admin/Tendero
    const [tabAdmin, setTabAdmin] = useState<'inventario' | 'usuarios'>('inventario');

    // Estado CRUD Usuarios (Supabase)
    const [listaUsuarios, setListaUsuarios] = useState<UsuarioDB[]>([]);
    const [cargandoUsuarios, setCargandoUsuarios] = useState(false);
    const [usuarioEditando, setUsuarioEditando] = useState<UsuarioDB | null>(null);
    const [editNombre, setEditNombre] = useState('');
    const [editPerfil, setEditPerfil] = useState<'Cliente' | 'Tendero'>('Cliente');

    // Estado del catálogo y búsqueda (conectado a Supabase)
    const [productos, setProductos] = useState<ProductoTienda[]>([]);
    const [cargandoProductos, setCargandoProductos] = useState(true);
    const [busqueda, setBusqueda] = useState('');
    const [productoExterno, setProductoExterno] = useState<any>(null);
    const [buscandoCatalogo, setBuscandoCatalogo] = useState(false);

    // Estado Cliente (Lista / Carrito)
    const [carrito, setCarrito] = useState<{ producto: ProductoTienda; cantidad: number }[]>([]);

    // Estado Tendero (Alta de nuevo producto con Cloudinary)
    const [mostrarFormNuevo, setMostrarFormNuevo] = useState(false);
    const [nuevoNombre, setNuevoNombre] = useState('');
    const [nuevoMarca, setNuevoMarca] = useState('');
    const [nuevoPrecio, setNuevoPrecio] = useState('');
    const [nuevoStock, setNuevoStock] = useState('10');
    const [nuevoCodigo, setNuevoCodigo] = useState('');
    const [fotoNubeUrl, setFotoNubeUrl] = useState<string | null>(null);
    const [subiendoFoto, setSubiendoFoto] = useState(false);
    const [guardandoProducto, setGuardandoProducto] = useState(false);

    // --- LEER PRODUCTOS DESDE SUPABASE ---
    const cargarProductosDB = async () => {
        setCargandoProductos(true);
        try {
            const { data, error } = await supabase
                .from('productos')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Error cargando productos:', error.message);
            } else if (data) {
                setProductos(
                    data.map((item: any) => ({
                        id: item.id,
                        codigo: item.codigo || '0000000000000',
                        nombre: item.nombre,
                        marca: item.marca || 'Tienda Local',
                        precio: Number(item.precio) || 0,
                        stock: Number(item.stock) ?? 0,
                        imagen: item.imagen || 'https://cdn-icons-png.flaticon.com/512/3081/3081986.png',
                    }))
                );
            }
        } catch (err) {
            console.error(err);
        } finally {
            setCargandoProductos(false);
        }
    };

    useEffect(() => {
        const inicializar = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data } = await supabase
                        .from('usuarios')
                        .select('nombre, perfil')
                        .eq('id', user.id)
                        .single();

                    if (data) {
                        setNombreUsuario(data.nombre);
                        const esAdmin = data.perfil === 'Tendero';
                        setPerfilUsuario(esAdmin ? 'Tendero' : 'Cliente');
                        if (esAdmin) {
                            cargarUsuariosDB();
                        }
                    }
                }
                await cargarProductosDB();
            } catch (error) {
                console.error(error);
            } finally {
                setCargandoPerfil(false);
            }
        };
        inicializar();
    }, []);

    // --- CRUD USUARIOS: READ ---
    const cargarUsuariosDB = async () => {
        setCargandoUsuarios(true);
        try {
            const { data, error } = await supabase
                .from('usuarios')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                mostrarAviso('Error al leer usuarios', error.message);
            } else if (data) {
                setListaUsuarios(data);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setCargandoUsuarios(false);
        }
    };

    // --- CRUD USUARIOS: UPDATE ---
    const iniciarEdicionUsuario = (u: UsuarioDB) => {
        setUsuarioEditando(u);
        setEditNombre(u.nombre || '');
        setEditPerfil(u.perfil === 'Tendero' ? 'Tendero' : 'Cliente');
    };

    const guardarEdicionUsuario = async () => {
        if (!usuarioEditando || !editNombre.trim()) {
            mostrarAviso('Campo requerido', 'El nombre no puede quedar vacío.');
            return;
        }

        const { error } = await supabase
            .from('usuarios')
            .update({ nombre: editNombre.trim(), perfil: editPerfil })
            .eq('id', usuarioEditando.id);

        if (error) {
            mostrarAviso('Error al actualizar', error.message);
            return;
        }

        setUsuarioEditando(null);
        await cargarUsuariosDB();
        mostrarAviso('Usuario actualizado', 'Los cambios se guardaron correctamente.');
    };

    // --- CRUD USUARIOS: DESACTIVAR / REACTIVAR ---
    const alternarEstadoUsuario = async (u: UsuarioDB) => {
        const nuevoEstado = u.activo === false ? true : false;
        const { error } = await supabase
            .from('usuarios')
            .update({ activo: nuevoEstado })
            .eq('id', u.id);

        if (error) {
            mostrarAviso('Aviso', `No se pudo cambiar el estado: ${error.message}`);
            return;
        }
        await cargarUsuariosDB();
        mostrarAviso(
            nuevoEstado ? 'Usuario reactivado' : 'Usuario desactivado',
            `La cuenta de ${u.nombre} ahora está ${nuevoEstado ? 'ACTIVA' : 'DESACTIVADA'}.`
        );
    };

    // --- CRUD USUARIOS: DELETE ---
    const eliminarUsuario = async (u: UsuarioDB) => {
        const confirmar =
            Platform.OS === 'web'
                ? window.confirm(`¿Seguro que deseas eliminar permanentemente a "${u.nombre}" (${u.email})?`)
                : true;

        if (!confirmar) return;

        const { error } = await supabase.from('usuarios').delete().eq('id', u.id);

        if (error) {
            mostrarAviso('Error al eliminar', error.message);
            return;
        }

        await cargarUsuariosDB();
        mostrarAviso('Usuario eliminado', `Se eliminó a ${u.nombre} del sistema.`);
    };

    const productosFiltrados = productos.filter(
        (p) =>
            p.nombre.toLowerCase().includes(busqueda.toLowerCase().trim()) ||
            p.codigo.includes(busqueda.trim())
    );

    const buscarEnCatalogoGlobal = async () => {
        const codigoLimpio = busqueda.trim().replace(/[^0-9]/g, '');
        if (!codigoLimpio) {
            mostrarAviso('Código requerido', 'Escribe un código de barras numérico para consultarlo en el catálogo.');
            return;
        }

        setBuscandoCatalogo(true);
        try {
            const respuesta = await fetch(`https://world.openfoodfacts.org/api/v0/product/${codigoLimpio}.json`);
            const datos = await respuesta.json();

            if (datos.status === 1) {
                const prod = datos.product;
                setProductoExterno({
                    codigo: codigoLimpio,
                    nombre: prod.product_name || 'Producto sin nombre',
                    marca: prod.brands || 'Genérico',
                    foto: prod.image_front_url || 'https://via.placeholder.com/150',
                });
            } else {
                setProductoExterno(null);
                mostrarAviso('Sin resultados', 'No se encontró ese código de barras en el catálogo.');
            }
        } catch (error) {
            console.error(error);
            mostrarAviso('Error de red', 'No se pudo conectar con el servicio de catálogo.');
        } finally {
            setBuscandoCatalogo(false);
        }
    };

    const consultarPrecioDolar = async () => {
        try {
            const respuesta = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
            const datos = await respuesta.json();
            mostrarAviso(
                'Tipo de Cambio Vigente',
                `1 USD = $${datos.rates.MXN} MXN\n\nReferencia para ajuste de precios de mercancía importada.`
            );
        } catch (error) {
            console.error(error);
            mostrarAviso('Error', 'No se pudo consultar la cotización del dólar.');
        }
    };

    const seleccionarYSubirFoto = async () => {
        const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permiso.granted) {
            mostrarAviso('Permiso requerido', 'Activa el acceso a tus archivos para subir la foto del producto.');
            return;
        }

        const resultado = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.6,
            base64: true,
        });

        if (resultado.canceled || !resultado.assets[0].base64) return;

        setSubiendoFoto(true);
        try {
            const base64Img = `data:image/jpeg;base64,${resultado.assets[0].base64}`;
            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file: base64Img,
                    upload_preset: CLOUDINARY_UPLOAD_PRESET,
                }),
            });
            const data = await res.json();

            if (data.secure_url) {
                setFotoNubeUrl(data.secure_url);
                mostrarAviso('Imagen cargada', 'Fotografía guardada correctamente.');
            } else {
                mostrarAviso('Error', data.error?.message || 'No se pudo subir la imagen.');
            }
        } catch (error) {
            console.error(error);
            mostrarAviso('Error de red', 'Falló la carga de la imagen.');
        } finally {
            setSubiendoFoto(false);
        }
    };

    // --- GUARDAR NUEVO PRODUCTO EN SUPABASE ---
    const guardarNuevoProducto = async () => {
        if (!nuevoNombre.trim() || !nuevoPrecio.trim()) {
            mostrarAviso('Campos incompletos', 'Ingresa al menos el nombre y el precio del producto.');
            return;
        }

        setGuardandoProducto(true);
        try {
            const { error } = await supabase.from('productos').insert([
                {
                    codigo: nuevoCodigo.trim() || '7500000000000',
                    nombre: nuevoNombre.trim(),
                    marca: nuevoMarca.trim() || 'Tienda Local',
                    precio: parseFloat(nuevoPrecio) || 0,
                    stock: parseInt(nuevoStock, 10) || 10,
                    imagen: fotoNubeUrl || 'https://cdn-icons-png.flaticon.com/512/3081/3081986.png',
                },
            ]);

            if (error) {
                mostrarAviso('Error al guardar producto', error.message);
                return;
            }

            setNuevoNombre('');
            setNuevoMarca('');
            setNuevoPrecio('');
            setNuevoStock('10');
            setNuevoCodigo('');
            setFotoNubeUrl(null);
            setMostrarFormNuevo(false);
            await cargarProductosDB();
            mostrarAviso('Producto publicado', 'El producto quedó guardado en la base de datos.');
        } catch (err) {
            console.error(err);
            mostrarAviso('Error', 'Ocurrió un problema al guardar el producto.');
        } finally {
            setGuardandoProducto(false);
        }
    };

    // --- ACTUALIZAR STOCK EN SUPABASE ---
    const cambiarStock = async (prod: ProductoTienda, delta: number) => {
        const nuevoValor = Math.max(0, prod.stock + delta);
        setProductos((prev) =>
            prev.map((p) => (p.id === prod.id ? { ...p, stock: nuevoValor } : p))
        );

        const { error } = await supabase
            .from('productos')
            .update({ stock: nuevoValor })
            .eq('id', prod.id);

        if (error) {
            mostrarAviso('Error al actualizar stock', error.message);
            cargarProductosDB();
        }
    };

    // --- ELIMINAR PRODUCTO EN SUPABASE ---
    const eliminarProducto = async (prod: ProductoTienda) => {
        const confirmar =
            Platform.OS === 'web'
                ? window.confirm(`¿Deseas eliminar "${prod.nombre}" del inventario?`)
                : true;

        if (!confirmar) return;

        const { error } = await supabase.from('productos').delete().eq('id', prod.id);
        if (error) {
            mostrarAviso('Error al eliminar', error.message);
            return;
        }
        await cargarProductosDB();
    };

    const agregarAlCarrito = (producto: ProductoTienda) => {
        if (producto.stock <= 0) {
            mostrarAviso('Agotado', 'Este producto no tiene existencias en este momento.');
            return;
        }
        setCarrito((prev) => {
            const existe = prev.find((item) => item.producto.id === producto.id);
            if (existe) {
                return prev.map((item) =>
                    item.producto.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item
                );
            }
            return [...prev, { producto, cantidad: 1 }];
        });
    };

    const totalCarrito = carrito.reduce((acc, item) => acc + item.producto.precio * item.cantidad, 0);

    const cerrarSesion = async () => {
        await supabase.auth.signOut();
        router.replace('/');
    };

    if (cargandoPerfil) {
        return (
            <View style={styles.centrado}>
                <ActivityIndicator size="large" color="#1E40AF" />
                <Text style={{ marginTop: 10, color: '#64748B' }}>Cargando tienda...</Text>
            </View>
        );
    }

    const esTendero = perfilUsuario === 'Tendero';

    return (
        <View style={styles.pantalla}>
            {/* BARRA SUPERIOR */}
            <View style={[styles.header, { backgroundColor: esTendero ? '#4C1D95' : '#1E3A8A' }]}>
                <View style={styles.headerInner}>
                    <View>
                        <Text style={styles.headerApp}>StockVecino</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                            <Ionicons
                                name={esTendero ? 'storefront-outline' : 'cart-outline'}
                                size={15}
                                color="#E2E8F0"
                            />
                            <Text style={styles.headerSaludo}>
                                {esTendero ? `Administrador: ${nombreUsuario}` : `Hola, ${nombreUsuario}`}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity style={styles.btnSalir} onPress={cerrarSesion}>
                        <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.btnSalirTexto}>Salir</Text>
                    </TouchableOpacity>
                </View>

                {/* PESTAÑAS DE NAVEGACIÓN PARA EL ADMIN */}
                {esTendero && (
                    <View style={styles.tabsAdmin}>
                        <TouchableOpacity
                            style={[styles.tabBtn, tabAdmin === 'inventario' && styles.tabBtnActivo]}
                            onPress={() => setTabAdmin('inventario')}
                        >
                            <Ionicons
                                name="cube-outline"
                                size={16}
                                color={tabAdmin === 'inventario' ? '#4C1D95' : '#E2E8F0'}
                            />
                            <Text style={[styles.tabTexto, tabAdmin === 'inventario' && styles.tabTextoActivo]}>
                                Inventario
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.tabBtn, tabAdmin === 'usuarios' && styles.tabBtnActivo]}
                            onPress={() => {
                                setTabAdmin('usuarios');
                                cargarUsuariosDB();
                            }}
                        >
                            <Ionicons
                                name="people-outline"
                                size={16}
                                color={tabAdmin === 'usuarios' ? '#4C1D95' : '#E2E8F0'}
                            />
                            <Text style={[styles.tabTexto, tabAdmin === 'usuarios' && styles.tabTextoActivo]}>
                                Usuarios
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            <ScrollView contentContainerStyle={styles.contenido}>
                <View style={styles.contenedorCentrado}>
                    {/* ==================== PANEL ADMIN: GESTIÓN DE USUARIOS (CRUD) ==================== */}
                    {esTendero && tabAdmin === 'usuarios' ? (
                        <View>
                            <View style={styles.crudHeaderRow}>
                                <View>
                                    <Text style={styles.seccionTitulo}>Administración de Usuarios</Text>
                                    <Text style={{ fontSize: 12, color: '#059669', fontWeight: '600' }}>
                                        Conectado ({listaUsuarios.length} registros)
                                    </Text>
                                </View>
                                <TouchableOpacity style={styles.btnRefrescar} onPress={cargarUsuariosDB}>
                                    <Ionicons name="refresh-outline" size={15} color="#1E293B" />
                                    <Text style={styles.btnRefrescarTexto}>Actualizar</Text>
                                </TouchableOpacity>
                            </View>

                            {usuarioEditando && (
                                <View style={styles.cardEditarUsuario}>
                                    <Text style={styles.editTitulo}>
                                        Editando usuario: {usuarioEditando.email}
                                    </Text>
                                    <TextInput
                                        style={styles.inputForm}
                                        placeholder="Nombre completo"
                                        value={editNombre}
                                        onChangeText={setEditNombre}
                                    />
                                    <View style={styles.rolesRow}>
                                        <TouchableOpacity
                                            style={[
                                                styles.rolOption,
                                                editPerfil === 'Cliente' && styles.rolOptionClienteActiva,
                                            ]}
                                            onPress={() => setEditPerfil('Cliente')}
                                        >
                                            <Ionicons
                                                name="cart-outline"
                                                size={16}
                                                color={editPerfil === 'Cliente' ? '#FFFFFF' : '#334155'}
                                            />
                                            <Text
                                                style={[
                                                    styles.rolOptionTexto,
                                                    editPerfil === 'Cliente' && { color: '#FFFFFF' },
                                                ]}
                                            >
                                                Cliente
                                            </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={[
                                                styles.rolOption,
                                                editPerfil === 'Tendero' && styles.rolOptionTenderoActiva,
                                            ]}
                                            onPress={() => setEditPerfil('Tendero')}
                                        >
                                            <Ionicons
                                                name="storefront-outline"
                                                size={16}
                                                color={editPerfil === 'Tendero' ? '#FFFFFF' : '#334155'}
                                            />
                                            <Text
                                                style={[
                                                    styles.rolOptionTexto,
                                                    editPerfil === 'Tendero' && { color: '#FFFFFF' },
                                                ]}
                                            >
                                                Tendero / Admin
                                            </Text>
                                        </TouchableOpacity>
                                    </View>

                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <TouchableOpacity
                                            style={[styles.btnGuardarProd, { flex: 1 }]}
                                            onPress={guardarEdicionUsuario}
                                        >
                                            <Text style={styles.btnGuardarProdTexto}>Guardar Cambios</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.btnCancelarEdit}
                                            onPress={() => setUsuarioEditando(null)}
                                        >
                                            <Text style={styles.btnCancelarEditTexto}>Cancelar</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}

                            {cargandoUsuarios ? (
                                <ActivityIndicator size="large" color="#4C1D95" style={{ marginTop: 20 }} />
                            ) : (
                                listaUsuarios.map((u) => {
                                    const estaDesactivado = u.activo === false;
                                    return (
                                        <View
                                            key={u.id}
                                            style={[
                                                styles.cardUsuario,
                                                estaDesactivado && {
                                                    opacity: 0.7,
                                                    borderColor: '#FCA5A5',
                                                    borderWidth: 1,
                                                },
                                            ]}
                                        >
                                            <View style={styles.usuarioTopRow}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.usuarioNombre}>
                                                        {u.nombre || 'Sin nombre'}{' '}
                                                        {estaDesactivado ? '(Desactivado)' : ''}
                                                    </Text>
                                                    <Text style={styles.usuarioEmail}>{u.email}</Text>
                                                </View>
                                                <View
                                                    style={[
                                                        styles.badgeRol,
                                                        {
                                                            backgroundColor:
                                                                u.perfil === 'Tendero' ? '#F3E8FF' : '#DBEAFE',
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.badgeRolTexto,
                                                            {
                                                                color:
                                                                    u.perfil === 'Tendero' ? '#6B21A8' : '#1E40AF',
                                                            },
                                                        ]}
                                                    >
                                                        {u.perfil || 'Cliente'}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.crudAccionesRow}>
                                                <TouchableOpacity
                                                    style={[styles.btnCrud, { backgroundColor: '#2563EB' }]}
                                                    onPress={() => iniciarEdicionUsuario(u)}
                                                >
                                                    <Ionicons name="create-outline" size={14} color="#FFFFFF" />
                                                    <Text style={styles.btnCrudTexto}>Editar</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[
                                                        styles.btnCrud,
                                                        {
                                                            backgroundColor: estaDesactivado
                                                                ? '#059669'
                                                                : '#D97706',
                                                        },
                                                    ]}
                                                    onPress={() => alternarEstadoUsuario(u)}
                                                >
                                                    <Ionicons
                                                        name={
                                                            estaDesactivado
                                                                ? 'checkmark-circle-outline'
                                                                : 'ban-outline'
                                                        }
                                                        size={14}
                                                        color="#FFFFFF"
                                                    />
                                                    <Text style={styles.btnCrudTexto}>
                                                        {estaDesactivado ? 'Activar' : 'Desactivar'}
                                                    </Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.btnCrud, { backgroundColor: '#DC2626' }]}
                                                    onPress={() => eliminarUsuario(u)}
                                                >
                                                    <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
                                                    <Text style={styles.btnCrudTexto}>Eliminar</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    );
                                })
                            )}
                        </View>
                    ) : (
                        /* ==================== VISTA DE CATÁLOGO / INVENTARIO ==================== */
                        <View>
                            {/* BARRA DE BÚSQUEDA */}
                            <View style={styles.buscadorBox}>
                                <TextInput
                                    style={styles.buscadorInput}
                                    placeholder="Buscar producto o código de barras..."
                                    placeholderTextColor="#94A3B8"
                                    value={busqueda}
                                    onChangeText={(txt) => {
                                        setBusqueda(txt);
                                        if (!txt) setProductoExterno(null);
                                    }}
                                />
                                <TouchableOpacity style={styles.btnBuscar} onPress={buscarEnCatalogoGlobal}>
                                    <Ionicons name="search-outline" size={16} color="#FFFFFF" />
                                    <Text style={styles.btnBuscarTexto}>Buscar</Text>
                                </TouchableOpacity>
                            </View>

                            {/* HERRAMIENTAS RÁPIDAS DEL TENDERO */}
                            {esTendero && (
                                <View style={styles.herramientasRow}>
                                    <TouchableOpacity
                                        style={[styles.btnHerramienta, { backgroundColor: '#7C3AED' }]}
                                        onPress={() => setMostrarFormNuevo(!mostrarFormNuevo)}
                                    >
                                        <Ionicons
                                            name={mostrarFormNuevo ? 'close-outline' : 'add-circle-outline'}
                                            size={17}
                                            color="#FFFFFF"
                                        />
                                        <Text style={styles.btnHerramientaTexto}>
                                            {mostrarFormNuevo ? 'Cerrar' : 'Nuevo Producto'}
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[styles.btnHerramienta, { backgroundColor: '#059669' }]}
                                        onPress={consultarPrecioDolar}
                                    >
                                        <Ionicons name="cash-outline" size={17} color="#FFFFFF" />
                                        <Text style={styles.btnHerramientaTexto}>Tipo de Cambio</Text>
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* FORMULARIO ALTA DE PRODUCTO */}
                            {esTendero && mostrarFormNuevo && (
                                <View style={styles.cardFormulario}>
                                    <Text style={styles.seccionTitulo}>Agregar Producto al Catálogo</Text>
                                    <TextInput
                                        style={styles.inputForm}
                                        placeholder="Nombre del producto (Ej. Galletas Marías)"
                                        value={nuevoNombre}
                                        onChangeText={setNuevoNombre}
                                    />
                                    <TextInput
                                        style={styles.inputForm}
                                        placeholder="Marca (Ej. Gamesa)"
                                        value={nuevoMarca}
                                        onChangeText={setNuevoMarca}
                                    />
                                    <View style={{ flexDirection: 'row', gap: 10 }}>
                                        <TextInput
                                            style={[styles.inputForm, { flex: 1 }]}
                                            placeholder="Precio ($ MXN)"
                                            keyboardType="numeric"
                                            value={nuevoPrecio}
                                            onChangeText={setNuevoPrecio}
                                        />
                                        <TextInput
                                            style={[styles.inputForm, { flex: 1 }]}
                                            placeholder="Stock inicial"
                                            keyboardType="numeric"
                                            value={nuevoStock}
                                            onChangeText={setNuevoStock}
                                        />
                                    </View>
                                    <TextInput
                                        style={styles.inputForm}
                                        placeholder="Código de barras"
                                        keyboardType="numeric"
                                        value={nuevoCodigo}
                                        onChangeText={setNuevoCodigo}
                                    />

                                    <TouchableOpacity
                                        style={styles.btnSubirFoto}
                                        onPress={seleccionarYSubirFoto}
                                        disabled={subiendoFoto}
                                    >
                                        <Ionicons
                                            name={fotoNubeUrl ? 'checkmark-circle-outline' : 'cloud-upload-outline'}
                                            size={18}
                                            color="#6B21A8"
                                        />
                                        <Text style={styles.btnSubirFotoTexto}>
                                            {subiendoFoto
                                                ? 'Subiendo fotografía...'
                                                : fotoNubeUrl
                                                ? 'Fotografía cargada (Cambiar)'
                                                : 'Subir Foto desde Galería'}
                                        </Text>
                                    </TouchableOpacity>

                                    {fotoNubeUrl && (
                                        <Image source={{ uri: fotoNubeUrl }} style={styles.previewFoto} />
                                    )}

                                    <TouchableOpacity
                                        style={styles.btnGuardarProd}
                                        onPress={guardarNuevoProducto}
                                        disabled={guardandoProducto}
                                    >
                                        <Text style={styles.btnGuardarProdTexto}>
                                            {guardandoProducto ? 'Guardando...' : 'Publicar en Tienda'}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* RESULTADO DE BÚSQUEDA EN CATÁLOGO GLOBAL */}
                            {buscandoCatalogo && (
                                <ActivityIndicator size="small" color="#1E40AF" style={{ marginVertical: 10 }} />
                            )}
                            {productoExterno && (
                                <View style={styles.cardCatalogoExterno}>
                                    <Text style={styles.badgeCatalogo}>Resultado del Catálogo Global</Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                                        <Image source={{ uri: productoExterno.foto }} style={styles.imgProducto} />
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.prodNombre}>{productoExterno.nombre}</Text>
                                            <Text style={styles.prodMarca}>Marca: {productoExterno.marca}</Text>
                                            <Text style={styles.prodCodigo}>Código: {productoExterno.codigo}</Text>
                                        </View>
                                        <Image
                                            source={{
                                                uri: `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${productoExterno.codigo}`,
                                            }}
                                            style={{ width: 65, height: 65 }}
                                        />
                                    </View>
                                </View>
                            )}

                            {/* RESUMEN DE LISTA DE MANDADO (SOLO CLIENTE) */}
                            {!esTendero && carrito.length > 0 && (
                                <View style={styles.cardCarrito}>
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                        }}
                                    >
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                            <Ionicons name="list-outline" size={18} color="#1E3A8A" />
                                            <Text style={styles.carritoTitulo}>
                                                Mi Lista ({carrito.reduce((s, i) => s + i.cantidad, 0)} art.)
                                            </Text>
                                        </View>
                                        <Text style={styles.carritoTotal}>Total: ${totalCarrito.toFixed(2)} MXN</Text>
                                    </View>
                                    {carrito.map((item) => (
                                        <Text key={item.producto.id} style={styles.carritoItem}>
                                            • {item.cantidad}x {item.producto.nombre} — $
                                            {(item.producto.precio * item.cantidad).toFixed(2)}
                                        </Text>
                                    ))}
                                    <TouchableOpacity onPress={() => setCarrito([])} style={{ marginTop: 8 }}>
                                        <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600' }}>
                                            Vaciar lista
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* LISTADO VISUAL DE PRODUCTOS DESDE BASE DE DATOS */}
                            <Text style={styles.seccionTitulo}>
                                {esTendero ? 'Inventario de la Tienda' : 'Productos Disponibles'}
                            </Text>

                            {cargandoProductos ? (
                                <ActivityIndicator size="large" color="#1E40AF" style={{ marginTop: 24 }} />
                            ) : productosFiltrados.length === 0 ? (
                                <View style={styles.cardVacio}>
                                    <Ionicons name="cube-outline" size={32} color="#94A3B8" />
                                    <Text style={{ color: '#64748B', marginTop: 8, textAlign: 'center' }}>
                                        {esTendero
                                            ? 'Aún no hay productos registrados. Haz clic en "Nuevo Producto" para agregar el primero.'
                                            : 'No hay productos disponibles en este momento.'}
                                    </Text>
                                </View>
                            ) : (
                                productosFiltrados.map((prod) => (
                                    <View key={prod.id} style={styles.cardProducto}>
                                        <Image source={{ uri: prod.imagen }} style={styles.imgProducto} />

                                        <View style={styles.infoProducto}>
                                            <Text style={styles.prodNombre}>{prod.nombre}</Text>
                                            <Text style={styles.prodMarca}>
                                                {prod.marca} • #{prod.codigo.slice(-6)}
                                            </Text>
                                            <Text style={styles.prodPrecio}>${prod.precio.toFixed(2)} MXN</Text>
                                            <Text
                                                style={[
                                                    styles.prodStock,
                                                    { color: prod.stock > 0 ? '#059669' : '#DC2626' },
                                                ]}
                                            >
                                                {prod.stock > 0 ? `Disponibles: ${prod.stock} pzas` : 'Agotado'}
                                            </Text>
                                        </View>

                                        {esTendero ? (
                                            <View style={{ alignItems: 'flex-end', gap: 8 }}>
                                                <View style={styles.controlesStock}>
                                                    <TouchableOpacity
                                                        style={styles.btnStock}
                                                        onPress={() => cambiarStock(prod, -1)}
                                                    >
                                                        <Text style={styles.btnStockTexto}>-</Text>
                                                    </TouchableOpacity>
                                                    <Text style={styles.stockNumero}>{prod.stock}</Text>
                                                    <TouchableOpacity
                                                        style={styles.btnStock}
                                                        onPress={() => cambiarStock(prod, 1)}
                                                    >
                                                        <Text style={styles.btnStockTexto}>+</Text>
                                                    </TouchableOpacity>
                                                </View>
                                                <TouchableOpacity onPress={() => eliminarProducto(prod)}>
                                                    <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600' }}>
                                                        Eliminar
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        ) : (
                                            <TouchableOpacity
                                                style={[
                                                    styles.btnAgregar,
                                                    { backgroundColor: prod.stock > 0 ? '#1D4ED8' : '#94A3B8' },
                                                ]}
                                                onPress={() => agregarAlCarrito(prod)}
                                            >
                                                <Text style={styles.btnAgregarTexto}>+ Lista</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                ))
                            )}
                        </View>
                    )}
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: '#F1F5F9' },
    centrado: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    header: {
        paddingTop: Platform.OS === 'web' ? 20 : 48,
        paddingBottom: 14,
        paddingHorizontal: 20,
        alignItems: 'center',
    },
    headerInner: {
        width: '100%',
        maxWidth: 680,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerApp: { color: '#FFFFFF', fontSize: 22, fontWeight: 'bold' },
    headerSaludo: { color: '#E2E8F0', fontSize: 13 },
    btnSalir: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 8,
    },
    btnSalirTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    tabsAdmin: {
        width: '100%',
        maxWidth: 680,
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    tabBtn: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.15)',
        alignItems: 'center',
    },
    tabBtnActivo: { backgroundColor: '#FFFFFF' },
    tabTexto: { color: '#E2E8F0', fontWeight: 'bold', fontSize: 13 },
    tabTextoActivo: { color: '#4C1D95' },
    contenido: { padding: 16, paddingBottom: 40, alignItems: 'center' },
    contenedorCentrado: { width: '100%', maxWidth: 680 },
    crudHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    btnRefrescar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    btnRefrescarTexto: { color: '#1E293B', fontWeight: 'bold', fontSize: 12 },
    cardEditarUsuario: {
        backgroundColor: '#FFFFFF',
        borderColor: '#7C3AED',
        borderWidth: 1.5,
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
    },
    editTitulo: { fontSize: 14, fontWeight: 'bold', color: '#4C1D95', marginBottom: 10 },
    rolesRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    rolOption: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
    },
    rolOptionClienteActiva: { backgroundColor: '#1E40AF', borderColor: '#1E40AF' },
    rolOptionTenderoActiva: { backgroundColor: '#4C1D95', borderColor: '#4C1D95' },
    rolOptionTexto: { fontWeight: 'bold', fontSize: 13, color: '#334155' },
    btnCancelarEdit: {
        backgroundColor: '#E2E8F0',
        paddingHorizontal: 16,
        justifyContent: 'center',
        borderRadius: 8,
    },
    btnCancelarEditTexto: { color: '#334155', fontWeight: 'bold', fontSize: 13 },
    cardUsuario: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        elevation: 2,
    },
    usuarioTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    usuarioNombre: { fontSize: 16, fontWeight: 'bold', color: '#0F172A' },
    usuarioEmail: { fontSize: 13, color: '#64748B', marginTop: 2 },
    badgeRol: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    badgeRolTexto: { fontSize: 12, fontWeight: 'bold' },
    crudAccionesRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
    btnCrud: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 8,
        borderRadius: 7,
        alignItems: 'center',
    },
    btnCrudTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 12 },
    buscadorBox: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 6,
        marginBottom: 14,
        elevation: 2,
    },
    buscadorInput: { flex: 1, paddingHorizontal: 12, fontSize: 15, color: '#0F172A' },
    btnBuscar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#1E40AF',
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: 8,
    },
    btnBuscarTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    herramientasRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    btnHerramienta: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 11,
        borderRadius: 9,
        alignItems: 'center',
    },
    btnHerramientaTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    seccionTitulo: { fontSize: 17, fontWeight: 'bold', color: '#1E293B', marginBottom: 8, marginTop: 2 },
    cardVacio: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardProducto: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        alignItems: 'center',
        elevation: 2,
    },
    imgProducto: { width: 64, height: 64, borderRadius: 8, resizeMode: 'contain', backgroundColor: '#F8FAFC' },
    infoProducto: { flex: 1, marginLeft: 12 },
    prodNombre: { fontSize: 15, fontWeight: 'bold', color: '#0F172A' },
    prodMarca: { fontSize: 12, color: '#64748B', marginTop: 2 },
    prodCodigo: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
    prodPrecio: { fontSize: 16, fontWeight: 'bold', color: '#1E40AF', marginTop: 4 },
    prodStock: { fontSize: 12, fontWeight: '600', marginTop: 2 },
    btnAgregar: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
    btnAgregarTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    controlesStock: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    btnStock: {
        backgroundColor: '#E2E8F0',
        width: 30,
        height: 30,
        borderRadius: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    btnStockTexto: { fontSize: 18, fontWeight: 'bold', color: '#1E293B' },
    stockNumero: { fontSize: 15, fontWeight: 'bold', color: '#0F172A', minWidth: 20, textAlign: 'center' },
    cardCarrito: {
        backgroundColor: '#EFF6FF',
        borderColor: '#BFDBFE',
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
    },
    carritoTitulo: { fontSize: 15, fontWeight: 'bold', color: '#1E3A8A' },
    carritoTotal: { fontSize: 16, fontWeight: 'bold', color: '#059669' },
    carritoItem: { fontSize: 13, color: '#334155', marginTop: 4 },
    cardCatalogoExterno: {
        backgroundColor: '#FFFFFF',
        borderColor: '#93C5FD',
        borderWidth: 1.5,
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    badgeCatalogo: { fontSize: 11, fontWeight: 'bold', color: '#1D4ED8' },
    cardFormulario: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
        elevation: 2,
    },
    inputForm: {
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 8,
        padding: 10,
        marginBottom: 10,
        fontSize: 14,
        backgroundColor: '#F8FAFC',
    },
    btnSubirFoto: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#F3E8FF',
        borderColor: '#A855F7',
        borderWidth: 1,
        padding: 11,
        borderRadius: 8,
        alignItems: 'center',
        marginBottom: 10,
    },
    btnSubirFotoTexto: { color: '#6B21A8', fontWeight: 'bold', fontSize: 13 },
    previewFoto: { width: 90, height: 90, alignSelf: 'center', borderRadius: 8, marginBottom: 10 },
    btnGuardarProd: { backgroundColor: '#4C1D95', padding: 12, borderRadius: 8, alignItems: 'center' },
    btnGuardarProdTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
});