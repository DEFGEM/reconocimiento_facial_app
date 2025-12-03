#!/bin/bash

# Activar entorno virtual si existe
if [ -d "venv" ]; then
    source venv/bin/activate
fi

# Instalar dependencias si es necesario
pip install --upgrade pip setuptools wheel
pip install Flask opencv-python-headless numpy Pillow

# Ejecutar la aplicación
echo "Iniciando aplicación en http://localhost:3000"
python app_simple.py
