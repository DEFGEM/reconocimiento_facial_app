import os
import base64
import json
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session
import cv2
import numpy as np
from PIL import Image
import io
import pickle

app = Flask(__name__)
app.secret_key = 'clave_secreta_para_sesiones_flask'


# Configuración de directorios
STATIC_DIR = os.path.join(os.path.dirname(__file__), 'static')
FOTOS_REFERENCIA_DIR = os.path.join(STATIC_DIR, 'fotos_referencia')
ENCODINGS_DIR = os.path.join(STATIC_DIR, 'encodings')

# Asegurar que los directorios existen
os.makedirs(FOTOS_REFERENCIA_DIR, exist_ok=True)
os.makedirs(ENCODINGS_DIR, exist_ok=True)

# Simulación de reconocimiento facial para demostración
class MockFaceRecognition:
    @staticmethod
    def face_locations(image):
        """Simula la detección de rostros - retorna una región central simulada"""
        height, width = image.shape[:2]
        # Simular un rostro en el centro de la imagen
        top = int(height * 0.2)
        right = int(width * 0.8)
        bottom = int(height * 0.8)
        left = int(width * 0.2)
        return [(top, right, bottom, left)]
    
    @staticmethod
    def face_encodings(image, known_face_locations=None):
        """Simula la generación de encodings faciales"""
        # Generar un "encoding" simulado (array de 128 valores aleatorios)
        return [np.random.rand(128)]
    
    @staticmethod
    def compare_faces(known_encodings, encoding, tolerance=0.6):
        """Simula la comparación de rostros"""
        # Simular coincidencia basada en un umbral aleatorio
        distance = np.random.random()
        return [distance < tolerance]
    
    @staticmethod
    def face_distance(known_encodings, encoding):
        """Simula el cálculo de distancia facial"""
        return [np.random.random()]

# Usar el reconocimiento facial simulado
face_recognition = MockFaceRecognition()

def decode_base64_image(base64_string):
    """Decodifica una imagen base64 y la convierte a formato numpy array"""
    try:
        # Remover el prefijo data:image/jpeg;base64, si existe
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        # Decodificar base64
        image_data = base64.b64decode(base64_string)
        
        # Convertir a imagen PIL
        image = Image.open(io.BytesIO(image_data))
        
        # Convertir a RGB si es necesario
        if image.mode != 'RGB':
            image = image.convert('RGB')
        
        # Convertir a numpy array
        image_array = np.array(image)
        
        return image_array
    except Exception as e:
        print(f"Error decodificando imagen: {e}")
        return None

def save_encoding(encoding, filename):
    """Guarda el encoding facial en un archivo .pkl"""
    encoding_path = os.path.join(ENCODINGS_DIR, filename)
    with open(encoding_path, 'wb') as f:
        pickle.dump(encoding, f)
    return encoding_path

def load_encoding(filename):
    """Carga el encoding facial desde un archivo .pkl"""
    encoding_path = os.path.join(ENCODINGS_DIR, filename)
    if os.path.exists(encoding_path):
        with open(encoding_path, 'rb') as f:
            return pickle.load(f)
    return None

def detect_and_encode_face(image_array):
    """Detecta rostros en la imagen y retorna su encoding"""
    try:
        # Detectar rostros
        face_locations = face_recognition.face_locations(image_array)
        
        if not face_locations:
            return None, "No se detectaron rostros en la imagen"
        
        # Tomar el primer rostro detectado
        face_location = face_locations[0]
        
        # Obtener el encoding del rostro
        face_encodings = face_recognition.face_encodings(image_array, known_face_locations=[face_location])
        
        if not face_encodings:
            return None, "No se pudo obtener el encoding del rostro"
        
        return face_encodings[0], face_location
    except Exception as e:
        return None, f"Error procesando la imagen: {str(e)}"

@app.route('/')
def index():
    """Página principal de la aplicación"""
    return render_template('index.html')

@app.route('/capture_reference', methods=['POST'])
def capture_reference():
    """Captura y guarda la foto de referencia"""
    try:
        print("=== DEBUG: Iniciando capture_reference ===")
        data = request.get_json()
        print(f"DEBUG: Data recibida: {type(data)}")
        
        if data is None:
            print("ERROR: No se pudo parsear JSON")
            return jsonify({'success': False, 'error': 'No se pudo parsear el JSON'}), 400
        
        image_data = data.get('image')
        print(f"DEBUG: image_data presente: {image_data is not None}")
        print(f"DEBUG: Longitud de image_data: {len(image_data) if image_data else 0}")
        
        if not image_data:
            print("ERROR: No se proporcionó imagen")
            return jsonify({'success': False, 'error': 'No se proporcionó imagen'}), 400
        
        # Decodificar imagen
        print("DEBUG: Intentando decodificar imagen...")
        image_array = decode_base64_image(image_data)
        if image_array is None:
            print("ERROR: Error decodificando la imagen")
            return jsonify({'success': False, 'error': 'Error decodificando la imagen'}), 400
        
        print(f"DEBUG: Imagen decodificada correctamente. Shape: {image_array.shape}")
        
        # Detectar y obtener encoding del rostro
        print("DEBUG: Detectando rostro...")
        face_encoding, face_location = detect_and_encode_face(image_array)
        
        if face_encoding is None:
            print(f"ERROR: No se detectó rostro: {face_location}")
            return jsonify({'success': False, 'error': face_location}), 400
        
        # Generar nombre único para la imagen
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"usuario_{timestamp}.png"
        filepath = os.path.join(FOTOS_REFERENCIA_DIR, filename)
        
        # Guardar la imagen
        image = Image.fromarray(image_array)
        image.save(filepath)
        
        # Guardar el encoding
        encoding_filename = f"usuario_{timestamp}.pkl"
        save_encoding(face_encoding, encoding_filename)
        
        # Guardar en sesión
        session['reference_image'] = filename
        session['reference_encoding'] = encoding_filename
        
        return jsonify({
            'success': True,
            'filename': filename,
            'face_location': face_location
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/verify_face', methods=['POST'])
def verify_face():
    """Verifica si el rostro coincide con la referencia"""
    try:
        data = request.get_json()
        image_data = data.get('image')
        
        if not image_data:
            return jsonify({'success': False, 'error': 'No se proporcionó imagen'}), 400
        
        # Verificar que existe una referencia
        if 'reference_encoding' not in session:
            return jsonify({'success': False, 'error': 'No hay imagen de referencia registrada'}), 400
        
        # Cargar encoding de referencia
        reference_encoding = load_encoding(session['reference_encoding'])
        if reference_encoding is None:
            return jsonify({'success': False, 'error': 'Error cargando el encoding de referencia'}), 400
        
        # Decodificar imagen
        image_array = decode_base64_image(image_data)
        if image_array is None:
            return jsonify({'success': False, 'error': 'Error decodificando la imagen'}), 400
        
        # Detectar y obtener encoding del rostro
        face_encoding, face_location = detect_and_encode_face(image_array)
        
        if face_encoding is None:
            return jsonify({
                'success': False,
                'error': face_location,
                'match': False,
                'face_location': None
            })
        
        # Comparar rostros
        matches = face_recognition.compare_faces([reference_encoding], face_encoding, tolerance=0.6)
        distance = face_recognition.face_distance([reference_encoding], face_encoding)[0]
        
        is_match = matches[0]
        
        return jsonify({
            'success': True,
            'match': is_match,
            'distance': float(distance),
            'face_location': face_location,
            'reference_image': session.get('reference_image', ''),
            'message': 'HI bienvenido patrón' if is_match else '¡CUIDADO!, ¡CUIDADO!, CUIDADO con el immpostor'
        })
        
    except Exception as e:
        return jsonify({'success': False, 'error': str(e), 'match': False}), 500

@app.route('/get_reference_image')
def get_reference_image():  
    """Obtiene la imagen de referencia actual"""
    if 'reference_image' in session:
        return jsonify({
            'has_reference': True,
            'filename': session['reference_image']
        })
    return jsonify({'has_reference': False})

@app.route('/clear_reference', methods=['POST'])
def clear_reference():
    """Limpia la referencia almacenada"""
    session.pop('reference_image', None)
    session.pop('reference_encoding', None)
    return jsonify({'success': True})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)