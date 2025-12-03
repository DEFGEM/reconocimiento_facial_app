class FaceRecognitionApp {
    constructor() {
        this.registerVideo = document.getElementById('registerVideo');
        this.verifyVideo = document.getElementById('verifyVideo');
        this.registerOverlay = document.getElementById('registerOverlay');
        this.verifyOverlay = document.getElementById('verifyOverlay');

        this.captureBtn = document.getElementById('captureBtn');
        this.stopRegisterCameraBtn = document.getElementById('stopRegisterCameraBtn');
        this.startRegisterCameraBtn = document.getElementById('startRegisterCameraBtn');
        this.startVerifyCameraBtn = document.getElementById('startVerifyCameraBtn');
        this.startVerifyBtn = document.getElementById('startVerifyBtn');
        this.stopVerifyBtn = document.getElementById('stopVerifyBtn');

        this.referenceImage = document.getElementById('referenceImage');
        this.referenceFilename = document.getElementById('referenceFilename');
        this.referenceImageContainer = document.getElementById('referenceImageContainer');

        this.resultSection = document.getElementById('resultSection');
        this.resultReferenceImage = document.getElementById('resultReferenceImage');
        this.resultCapturedImage = document.getElementById('resultCapturedImage');
        this.resultMessage = document.getElementById('resultMessage');

        this.registerLoading = document.getElementById('registerLoading');
        this.verifyStatus = document.getElementById('verifyStatus');

        this.isVerificationActive = false;
        this.isRegisterCameraActive = false;
        this.isVerifyCameraActive = false;
        this.verificationInterval = null;
        this.registerStream = null;
        this.verifyStream = null;

        this.init();
    }

    async init() {
        try {
            // Inicializar cámaras
            await this.initCameras();

            // Configurar event listeners
            this.setupEventListeners();

            // Verificar si existe una referencia previa
            await this.checkExistingReference();

            console.log('Aplicación inicializada correctamente');
        } catch (error) {
            console.error('Error inicializando la aplicación:', error);
            this.showError('Error al inicializar la aplicación: ' + error.message);
        }
    }

    async initCameras() {
        try {
            const constraints = {
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                }
            };

            // Solo inicializar la cámara de registro al inicio
            this.registerStream = await navigator.mediaDevices.getUserMedia(constraints);
            this.registerVideo.srcObject = this.registerStream;
            this.isRegisterCameraActive = true;

            // La cámara de verificación permanece apagada
            this.verifyVideo.srcObject = null;
            this.isVerifyCameraActive = false;

            console.log('Cámara de registro inicializada correctamente');
        } catch (error) {
            console.error('Error accediendo a la cámara:', error);
            throw new Error('No se pudo acceder a la cámara. Por favor, verifica los permisos.');
        }
    }

    setupEventListeners() {
        this.captureBtn.addEventListener('click', () => this.captureReferencePhoto());
        this.stopRegisterCameraBtn.addEventListener('click', () => this.stopRegisterCamera());
        this.startRegisterCameraBtn.addEventListener('click', () => this.startRegisterCamera());
        this.startVerifyCameraBtn.addEventListener('click', () => this.startVerifyCamera());
        this.startVerifyBtn.addEventListener('click', () => this.startVerification());
        this.stopVerifyBtn.addEventListener('click', () => this.stopVerification());
    }

    async checkExistingReference() {
        try {
            const response = await fetch('/get_reference_image');
            const data = await response.json();

            if (data.has_reference) {
                this.displayReferenceImage(data.filename);
            }
        } catch (error) {
            console.error('Error verificando referencia existente:', error);
        }
    }

    async captureReferencePhoto() {
        try {
            // Validar que el video esté activo y listo
            if (!this.isRegisterCameraActive || !this.registerVideo.srcObject) {
                this.showError('La cámara no está activa. Por favor, espera a que se inicie.');
                return;
            }

            // Validar que el video tenga dimensiones válidas
            if (this.registerVideo.videoWidth === 0 || this.registerVideo.videoHeight === 0) {
                this.showError('El video aún no está listo. Por favor, espera un momento.');
                return;
            }

            this.setLoadingState(true, 'register');

            // Capturar frame del video
            const canvas = document.createElement('canvas');
            canvas.width = this.registerVideo.videoWidth;
            canvas.height = this.registerVideo.videoHeight;

            console.log(`Capturando imagen: ${canvas.width}x${canvas.height}`);

            const ctx = canvas.getContext('2d');
            ctx.drawImage(this.registerVideo, 0, 0);

            // Convertir a base64
            const imageData = canvas.toDataURL('image/jpeg', 0.8);

            console.log(`Tamaño de imagen base64: ${imageData.length} caracteres`);

            // Validar que la imagen no esté vacía
            if (imageData.length < 1000) {
                this.showError('Error: La imagen capturada está vacía. Intenta de nuevo.');
                this.setLoadingState(false, 'register');
                return;
            }

            // Enviar al servidor
            const response = await fetch('/capture_reference', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ image: imageData })
            });

            const result = await response.json();

            if (result.success) {
                this.displayReferenceImage(result.filename);
                this.showSuccess('Foto de referencia capturada correctamente');

                // Mostrar overlay de detección facial
                this.showFaceOverlay(this.registerOverlay, result.face_location);

                // Mostrar botón para apagar cámara
                this.stopRegisterCameraBtn.style.display = 'inline-block';
            } else {
                this.showError(result.error || 'Error capturando la foto de referencia');
            }

        } catch (error) {
            console.error('Error capturando foto de referencia:', error);
            this.showError('Error al capturar la foto: ' + error.message);
        } finally {
            this.setLoadingState(false, 'register');
        }
    }

    displayReferenceImage(filename) {
        this.referenceImage.src = `/static/fotos_referencia/${filename}`;
        this.referenceFilename.textContent = filename;
        this.referenceImageContainer.style.display = 'block';

        // Actualizar imagen en la sección de resultados
        this.resultReferenceImage.src = `/static/fotos_referencia/${filename}`;
    }

    stopRegisterCamera() {
        if (this.registerStream) {
            // Detener todos los tracks del stream
            this.registerStream.getTracks().forEach(track => track.stop());
            this.registerVideo.srcObject = null;
            this.isRegisterCameraActive = false;

            // Ocultar botón de apagar cámara y mostrar botón de encender
            this.stopRegisterCameraBtn.style.display = 'none';
            this.startRegisterCameraBtn.style.display = 'inline-block';

            this.showSuccess('Cámara de registro apagada');
            console.log('Cámara de registro detenida');
        }
    }

    async startRegisterCamera() {
        try {
            const constraints = {
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                }
            };

            // Iniciar stream de registro
            this.registerStream = await navigator.mediaDevices.getUserMedia(constraints);
            this.registerVideo.srcObject = this.registerStream;
            this.isRegisterCameraActive = true;

            // Actualizar UI - ocultar botón de encender y mostrar botón de apagar
            this.startRegisterCameraBtn.style.display = 'none';
            this.stopRegisterCameraBtn.style.display = 'inline-block';

            this.showSuccess('Cámara de registro encendida');
            console.log('Cámara de registro iniciada');

        } catch (error) {
            console.error('Error iniciando cámara de registro:', error);
            this.showError('No se pudo acceder a la cámara de registro');
        }
    }

    async startVerifyCamera() {
        try {
            const constraints = {
                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                }
            };

            // Iniciar stream de verificación
            this.verifyStream = await navigator.mediaDevices.getUserMedia(constraints);
            this.verifyVideo.srcObject = this.verifyStream;
            this.isVerifyCameraActive = true;

            // Actualizar UI
            this.startVerifyCameraBtn.style.display = 'none';
            this.startVerifyBtn.style.display = 'inline-block';

            this.showSuccess('Cámara de verificación encendida');
            console.log('Cámara de verificación iniciada');

        } catch (error) {
            console.error('Error iniciando cámara de verificación:', error);
            this.showError('No se pudo acceder a la cámara de verificación');
        }
    }

    stopVerifyCamera() {
        if (this.verifyStream) {
            // Detener todos los tracks del stream
            this.verifyStream.getTracks().forEach(track => track.stop());
            this.verifyVideo.srcObject = null;
            this.isVerifyCameraActive = false;

            // Actualizar UI
            this.startVerifyCameraBtn.style.display = 'inline-block';
            this.startVerifyBtn.style.display = 'none';

            console.log('Cámara de verificación detenida');
        }
    }


    async startVerification() {
        try {
            // Verificar que la cámara de verificación esté encendida
            if (!this.isVerifyCameraActive) {
                this.showError('Por favor, enciende la cámara de verificación primero');
                return;
            }

            // Verificar que existe una referencia
            const response = await fetch('/get_reference_image');
            const data = await response.json();

            if (!data.has_reference) {
                this.showError('Por favor, registre primero una foto de referencia');
                return;
            }

            this.isVerificationActive = true;
            this.updateVerificationUI();

            // Iniciar verificación periódica
            this.verificationInterval = setInterval(() => {
                this.performVerification();
            }, 500); // Verificar cada 500ms

            this.showSuccess('Verificación iniciada');

        } catch (error) {
            console.error('Error iniciando verificación:', error);
            this.showError('Error al iniciar la verificación');
        }
    }

    stopVerification() {
        this.isVerificationActive = false;

        if (this.verificationInterval) {
            clearInterval(this.verificationInterval);
            this.verificationInterval = null;
        }

        this.updateVerificationUI();
        this.hideFaceOverlay(this.verifyOverlay);

        // Apagar también la cámara de verificación
        this.stopVerifyCamera();

        this.showSuccess('Verificación detenida');
    }

    async performVerification() {
        if (!this.isVerificationActive) return;

        try {
            // Capturar frame del video
            const canvas = document.createElement('canvas');
            canvas.width = this.verifyVideo.videoWidth;
            canvas.height = this.verifyVideo.videoHeight;

            const ctx = canvas.getContext('2d');
            ctx.drawImage(this.verifyVideo, 0, 0);

            // Convertir a base64
            const imageData = canvas.toDataURL('image/jpeg', 0.8);

            // Enviar al servidor para verificación
            const response = await fetch('/verify_face', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ image: imageData })
            });

            const result = await response.json();

            if (result.success) {
                this.displayVerificationResult(result, canvas);
            } else {
                console.warn('Error en verificación:', result.error);
                this.hideFaceOverlay(this.verifyOverlay);
            }

        } catch (error) {
            console.error('Error en verificación:', error);
            this.hideFaceOverlay(this.verifyOverlay);
        }
    }

    displayVerificationResult(result, canvas) {
        // Mostrar overlay de detección facial
        if (result.face_location) {
            this.showFaceOverlay(this.verifyOverlay, result.face_location, !result.match);
        }

        // Mostrar sección de resultados
        if (!this.resultSection.style.display || this.resultSection.style.display === 'none') {
            this.resultSection.style.display = 'block';
        }

        // Actualizar imagen capturada
        this.resultCapturedImage.src = canvas.toDataURL('image/jpeg', 0.8);

        // Actualizar mensaje
        this.updateResultMessage(result);
    }

    updateResultMessage(result) {
        const message = result.message;
        const isMatch = result.match;

        this.resultMessage.textContent = message;

        // Remover clases anteriores
        this.resultMessage.classList.remove('message-success', 'message-danger', 'message-warning');

        // Aplicar clase según el resultado
        if (isMatch) {
            this.resultMessage.classList.add('message-success');
        } else {
            this.resultMessage.classList.add('message-danger');
        }
    }

    showFaceOverlay(overlay, faceLocation, noMatch = false) {
        if (!faceLocation) {
            overlay.style.display = 'none';
            return;
        }

        const video = overlay.parentElement.querySelector('video');
        const videoRect = video.getBoundingClientRect();

        // face_location viene como [top, right, bottom, left]
        const [top, right, bottom, left] = faceLocation;

        // Calcular posición y tamaño del overlay
        const width = right - left;
        const height = bottom - top;

        // Escalar coordenadas al tamaño del video en pantalla
        const scaleX = videoRect.width / video.videoWidth;
        const scaleY = videoRect.height / video.videoHeight;

        overlay.style.left = `${left * scaleX}px`;
        overlay.style.top = `${top * scaleY}px`;
        overlay.style.width = `${width * scaleX}px`;
        overlay.style.height = `${height * scaleY}px`;

        // Aplicar clase según si coincide o no
        overlay.classList.remove('no-match');
        if (noMatch) {
            overlay.classList.add('no-match');
        }

        overlay.style.display = 'block';
    }

    hideFaceOverlay(overlay) {
        overlay.style.display = 'none';
    }

    updateVerificationUI() {
        if (this.isVerificationActive) {
            this.startVerifyBtn.style.display = 'none';
            this.stopVerifyBtn.style.display = 'inline-block';
            this.verifyStatus.textContent = 'Verificación activa';
            this.verifyStatus.className = 'status-indicator status-active';
        } else {
            this.startVerifyBtn.style.display = 'inline-block';
            this.stopVerifyBtn.style.display = 'none';
            this.verifyStatus.textContent = 'Verificación desactivada';
            this.verifyStatus.className = 'status-indicator status-inactive';
        }
    }

    setLoadingState(isLoading, type) {
        if (type === 'register') {
            this.registerLoading.style.display = isLoading ? 'block' : 'none';
            this.captureBtn.disabled = isLoading;
            this.captureBtn.innerHTML = isLoading
                ? '<span class="spinner-border spinner-border-sm me-2"></span>Procesando...'
                : '<i class="fas fa-camera me-2"></i>Tomar Foto de Referencia';
        }
    }

    showSuccess(message) {
        this.showMessage(message, 'success');
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    showMessage(message, type) {
        // Crear un toast simple para mensajes
        const toast = document.createElement('div');
        toast.className = `alert alert-${type === 'success' ? 'success' : 'danger'} alert-dismissible fade show position-fixed`;
        toast.style.cssText = 'top: 20px; right: 20px; z-index: 1050; min-width: 300px;';
        toast.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;

        document.body.appendChild(toast);

        // Remover después de 5 segundos
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 5000);
    }
}

// Inicializar la aplicación cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
    new FaceRecognitionApp();
});