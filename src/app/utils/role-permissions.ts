import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, defaultIfEmpty, map } from 'rxjs/operators';
import { ConfiguracionService } from '../services/configuracion.service';

@Injectable({ providedIn: 'root' })
export class PermisosUtils {
  constructor(private readonly configuracionService: ConfiguracionService) {}

  /**
   * Consulta en una sola llamada si los roles dados tienen permiso sobre cada opción.
   * Retorna un mapa opción → boolean; arranca en false hasta recibir respuesta.
   */
  obtenerPermisos(roles: string[], opciones: string[]): Observable<Record<string, boolean>> {
    const vacio = opciones.reduce(
      (acc, op) => ({ ...acc, [op]: false }),
      {} as Record<string, boolean>
    );
    if (!opciones.length) return of(vacio);
    if (!roles.length) {
      console.error('[PermisosUtils] El usuario no tiene roles en localStorage.user: todos los permisos quedan en false y no se consulta el servicio.');
      return of(vacio);
    }
    const endpoint = `perfil_x_menu_opcion?limit=-1&query=Opcion__Nombre__in:${opciones.join('|')},Perfil__Nombre__in:${roles.join('|')}`;
    return this.configuracionService.get(endpoint).pipe(
      // El gestor de peticiones devuelve [] (sin emitir nada) ante un 200 que no es JSON, p. ej. el HTML de la
      // propia aplicación cuando la URL del servicio no está definida: sin esto el flujo termina vacío sin avisar.
      defaultIfEmpty(null),
      map((response: any) => {
        if (response === null || response === undefined) {
          console.error('[PermisosUtils] El servicio de configuración no devolvió una respuesta válida (¿CONFIGURACION_SERVICE sin definir o respuesta que no es JSON?): todos los permisos quedan en false.');
          return vacio;
        }
        let data: any[];
        if (Array.isArray(response?.Data)) {
          data = response.Data;
        } else if (Array.isArray(response)) {
          data = response;
        } else {
          if (!(typeof response === 'object' && 'Data' in response)) {
            console.warn('[PermisosUtils] Forma de respuesta inesperada del servicio de configuración; se tratan los permisos como no concedidos.', response);
          }
          data = [];
        }
        const concedidos = new Set(
          data.map((row: any) => row?.Opcion?.Nombre).filter(Boolean)
        );
        return opciones.reduce(
          (acc, op) => ({ ...acc, [op]: concedidos.has(op) }),
          {} as Record<string, boolean>
        );
      }),
      catchError((error) => {
        console.error('[PermisosUtils] Falló la consulta de permisos al servicio de configuración: todos los permisos quedan en false.', error);
        return of(vacio);
      })
    );
  }
}
