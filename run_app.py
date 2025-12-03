import os
import sys

# Agregar el directorio actual al path de Python
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Importar y ejecutar la aplicación
from app_simple import app

if __name__ == '__main__':
    print("Iniciando aplicación de reconocimiento facial...")
    print("La aplicación está usando un sistema de reconocimiento facial simulado para demostración")
    print("La aplicación se ejecutará en http://localhost:5000")
    app.run(debug=True, host='0.0.0.0', port=5000)