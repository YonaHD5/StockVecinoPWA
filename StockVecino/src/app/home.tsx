import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Button, Image, StyleSheet, Text, TextInput, View } from 'react-native';

export default function HomeScreen() {
    const [codigo, setCodigo] = useState('');
    const [productoInfo, setProductoInfo] = useState<any>(null);

    // --- API 1: Catálogo de Open Food Facts ---
    const buscarProductoEnCatalogo = async () => {
        if (!codigo) {
            Alert.alert("Atención", "Por favor ingresa un código de barras.");
            return;
        }

        try {
            const respuesta = await fetch(`https://world.openfoodfacts.org/api/v0/product/${codigo}.json`);
            const datos = await respuesta.json();

            if (datos.status === 1) {
                const producto = datos.product;
                setProductoInfo({
                    nombre: producto.product_name || 'Sin nombre',
                    marca: producto.brands || 'Sin marca',
                    foto: producto.image_front_url
                });
                Alert.alert("¡Éxito!", "Producto encontrado en el catálogo global.");
            } else {
                Alert.alert("No encontrado", "El producto no existe en el catálogo.");
                setProductoInfo(null);
            }
        } catch (error) {
            console.error(error);
            Alert.alert("Error de red", "No se pudo conectar con la API de catálogo.");
        }
    };

    // --- API 3: Tipo de Cambio (Dólar a Pesos Mexicanos) ---
    const consultarPrecioDolar = async () => {
        try {
            const respuesta = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
            const datos = await respuesta.json();
            const precioMXN = datos.rates.MXN; // Extraemos el valor del peso mexicano
            
            Alert.alert(
                "Tipo de Cambio (API 3)", 
                `💵 El precio del Dólar hoy es de: $${precioMXN} MXN\n\nÚtil para calcular costos de mercancía importada.`
            );
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "No se pudo conectar con la API de divisas.");
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.titulo}>Nuevo Producto</Text>
            
            <Text style={styles.label}>Código de barras:</Text>
            <TextInput
                style={styles.input}
                placeholder="Ej. 7501055310883"
                value={codigo}
                onChangeText={setCodigo}
                keyboardType="numeric"
            />
            
            <View style={styles.botonesContainer}>
                <Button title="Buscar en Catálogo (API 1)" onPress={buscarProductoEnCatalogo} color="#0056b3" />
            </View>

            <View style={styles.botonesContainer}>
                <Button title="Consultar Dólar Hoy (API 3)" onPress={consultarPrecioDolar} color="#28a745" />
            </View>

            {productoInfo && (
                <View style={styles.tarjeta}>
                    <Text style={styles.textoResaltado}>Nombre: <Text style={styles.textoNormal}>{productoInfo.nombre}</Text></Text>
                    <Text style={styles.textoResaltado}>Marca: <Text style={styles.textoNormal}>{productoInfo.marca}</Text></Text>
                    
                    {productoInfo.foto && (
                        <Image source={{ uri: productoInfo.foto }} style={styles.imagen} />
                    )}

                    {/* API 2: GENERADOR DE QR */}
                    <Text style={[styles.textoResaltado, { marginTop: 20, textAlign: 'center' }]}>QR del Producto (API 2):</Text>
                    <Image 
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${codigo}` }} 
                        style={{ width: 150, height: 150, alignSelf: 'center', marginTop: 10 }} 
                        resizeMode="contain"
                    />
                </View>
            )}

            <View style={{ marginTop: 40 }}>
                <Button title="Cerrar Sesión" onPress={() => router.replace('/')} color="#d9534f" />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, padding: 20, justifyContent: 'center', backgroundColor: '#f4f4f4' },
    titulo: { fontSize: 28, fontWeight: 'bold', marginBottom: 30, textAlign: 'center', color: '#333' },
    label: { fontSize: 16, marginBottom: 5, color: '#555' },
    input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ccc', padding: 12, marginBottom: 15, borderRadius: 8, fontSize: 16 },
    botonesContainer: { marginBottom: 15 },
    tarjeta: { marginTop: 10, padding: 20, backgroundColor: '#fff', borderRadius: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
    textoResaltado: { fontSize: 16, fontWeight: 'bold', marginBottom: 8, color: '#333' },
    textoNormal: { fontWeight: 'normal', color: '#666' },
    imagen: { width: 120, height: 120, marginTop: 15, alignSelf: 'center', resizeMode: 'contain' }
});
