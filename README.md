# Guía de Implementación: Sistema Distribuido con Arquitectura de 3 Capas (Modelo Cuadrático, Redis y Apache2)

Este documento detalla el proceso completo de configuración, despliegue y resolución de problemas de un sistema distribuido de tres capas en un entorno de red NAT utilizando VirtualBox y una máquina física anfitriona (CachyOS).

---

## Arquitectura de Red y Reenvío de Puertos (Port Forwarding)

Debido a que las máquinas virtuales se encuentran en una red NAT aislada, se configuró el reenvío de puertos en VirtualBox para permitir la administración SSH y la comunicación de la interfaz web desde la máquina física anfitriona a través de `localhost`.

### Tabla de Reglas de Red en VirtualBox

| Nombre | Protocolo | IP Anfitrión | Puerto Anfitrión | IP Invitado | Puerto Invitado | Servicio / Rol |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **BACKEND(VM2)** | TCP | *Vacío* | `3454` | `10.0.2.16` | `3454` | API Express (Node.js) |
| **FRONTEND(VM3)** | TCP | *Vacío* | `8080` | `10.0.2.17` | `8080` | Servidor Web Apache2 |
| **mv1** | TCP | *Vacío* | `2221` | `10.0.2.15` | `22` | SSH a VM1 (Redis) |
| **mv2** | TCP | *Vacío* | `2222` | `10.0.2.16` | `22` | SSH a VM2 (Backend) |
| **mv3** | TCP | *Vacío* | `2223` | `10.0.2.17` | `22` | SSH a VM3 (Frontend) |

---

## Configuración y Preparación de las Máquinas Virtuales

### 1. Máquina 1 (Caché): Servidor Redis

Capa encargada del almacenamiento en caché de alto rendimiento para optimizar los tiempos de respuesta del modelo.

- **Instalación:** Se instaló el servidor de Redis (`redis-server`).
- **Configuración de Seguridad:** Se configuró el archivo `/etc/redis/redis.conf` para habilitar la autenticación mediante contraseña requerida:
```text
requirepass <colocar_contrasenia>
```
- **Modificacion del archivo redis.conf:** Se buscó la siguiente linea en el directorio **/etc/redis/redis.conf** y se aplicó el siguiente cambio: **bind: 0.0.0.0 -::1**.  
  En el archivo original que se genera cuando se instala redis, se debe buscar una linea que sea similar a la mencionada anteriormente, y quitar el signo **#**.

- **Acceso de Red:** Se configuró para escuchar peticiones en la red interna, permitiendo que la VM2 (Backend) se conecte de forma remota a la IP `10.0.2.15:6379`.

---

### 2. Máquina 2 (Backend): Servidor Node.js

Capa lógica encargada de exponer el endpoint, entrenar el modelo matemático y gestionar la persistencia temporal en la caché.

- **Instalación de Dependencias:** Se inicializó el entorno de Node.js e instalaron los paquetes esenciales:

```bash
npm install express cors regression redis
```

- **Configuración del Servidor:**
  - Se configuró `app.listen()` adjuntando la interfaz global `0.0.0.0` para permitir tráfico entrante externo a la VM.
  - Se integró el middleware `cors` al inicio de la cadena de Express para mitigar los bloqueos de seguridad del navegador.

- **Conexión a Redis:** El cliente se configuró apuntando de forma explícita a la VM1:

```javascript
url: 'redis://m4t14s@10.0.2.15:6379'
```

---

### 3. Máquina 3 (Frontend): Servidor Apache2

Capa de presentación que aloja los archivos estáticos visibles por el cliente.

- **Despliegue del Sitio:** Se migró el archivo de interfaz de usuario (`index.html`) al directorio público por defecto de Apache: `/var/www/html/`.
- **Permisos del Sistema:** Se asignó la propiedad al usuario del servidor web (`www-data`) para evitar errores de acceso denegado (*403 Forbidden*):

```bash
sudo chown -R www-data:www-data /var/www/html/
sudo chmod -R 755 /var/www/html/
```

- **Configuración de Puertos:** En el archivo `/etc/apache2/ports.conf` se validó la escucha en el puerto `8080`, coordinado simétricamente con el archivo de VirtualHost `/etc/apache2/sites-available/000-default.conf`.

---

## Bitácora de Problemas Encontrados y Soluciones

### 1. Error 403 Forbidden en el Frontend

- **Causa:** Restricciones de lectura en los archivos cargados en `/var/www/html`.
- **Solución:** Se regularizaron los permisos de Linux otorgando lectura y ejecución pública (`755`) bajo el propietario `www-data`.

### 2. Retraso prolongado (Timeout) y subsiguiente NetworkError

- **Causa:** El frontend (`index.html`) intentaba comunicarse directamente con la IP interna de VirtualBox `10.0.2.16`. Al ejecutarse desde el navegador físico, la máquina anfitriona desconocía la ruta hacia esa subred privada de NAT.
- **Solución:** Se comprendió que el navegador físico debe interactuar utilizando el *loopback* local (`127.0.0.1`) con los puertos mapeados en el reenvío de VirtualBox.

### 3. Error de CORS instantáneo posterior al ajuste de red

- **Causa:** El navegador bloqueaba el flujo de datos. Al auditar los sockets internos de la VM2 con el comando `sudo ss -tulpn | grep :3000`, se descubrió que el proceso de Node.js no estaba activo (se caía al perder conexión inicial con Redis). Se reinició el servicio Node y se limpió la caché del navegador de forma forzada (`Ctrl + Shift + R`).

### 4. Persistencia de la falla de conexión al Backend (curl fallido desde CachyOS)

- **Causa:** Descoordinación en los números de puerto en las reglas de reenvío. El script JavaScript apuntaba al puerto estándar `3000`, pero en VirtualBox la regla exponía el Backend en el puerto `3454`.
- **Solución:** Al corregir la constante en el archivo `index.html` hacia `http://127.0.0.1:3454/calcular`, el flujo de datos se completó de manera perfecta y reactiva.
