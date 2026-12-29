import { Injectable } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { TerceroMidService } from './sga_tercero_mid.service';
import { TercerosService } from './terceros.service';
import { UbicacionService } from './ubicacion.service';

interface Opcion {
  Id: number;
  Nombre?: string;
  GrupoInfoComplementariaId?: { Id: number };
}

export interface DatosComplementarios {
  Tercero: number;
  GrupoSanguineo?: Opcion;
  Rh?: Opcion;
  TipoPoblacion: Opcion[];
  TipoDiscapacidad: Opcion[];
  IdDocumentoPoblacion?: number;
  IdDocumentoDiscapacidad?: number;
  Lugar?: { Id: number; Lugar: Record<string, Opcion> };
  GrupoSisben?: string;
  hermanosUnivesidad?: string;
  EPS?: Opcion;
  FechaVinculacionEPS?: string;
  EstadoCivil?: Opcion;
  OrientacionSexual?: Opcion;
  IdentidadGenero?: Opcion;
}

export interface ConsultaComplementaria {
  estado: 'nuevo' | 'parcial' | 'existente';
  datos: DatosComplementarios;
}

function idValido(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

function tieneRegistros(datos: DatosComplementarios): boolean {
  return !!(datos.TipoPoblacion.length || datos.TipoDiscapacidad.length ||
    datos.GrupoSanguineo || datos.Rh || datos.EPS || datos.GrupoSisben != null ||
    datos.hermanosUnivesidad != null || datos.EstadoCivil || datos.IdentidadGenero ||
    datos.OrientacionSexual || datos.IdDocumentoDiscapacidad || datos.IdDocumentoPoblacion);
}

function lista(res: any): any[] {
  if (res?.Success === false || Number(res?.Status) >= 400) throw new Error('Error del CRUD');
  const items = res?.Data ?? res;
  if (!Array.isArray(items)) throw new Error('Respuesta inesperada del CRUD');
  if (items.length === 1 && items[0] && !Object.keys(items[0]).length) return [];
  if (items.some(item => !idValido(item?.Id))) throw new Error('Registro incompleto');
  return items;
}

function opciones(valor: any): Opcion[] {
  if (valor == null) return [];
  const items = [valor].flat(2);
  if (items.some(item => !idValido(item?.Id))) throw new Error('Selección inválida');
  return items;
}

@Injectable({ providedIn: 'root' })
export class InformacionComplementariaService {
  constructor(
    private mid: TerceroMidService,
    private crud: TercerosService,
    private ubicacion: UbicacionService
  ) {}

  async consultar(tercero: number | string | null): Promise<ConsultaComplementaria> {
    const id = typeof tercero === 'string' && /^\d+$/.test(tercero) ? Number(tercero) : tercero;
    if (!idValido(id)) throw new Error('Identificador de aspirante inválido');
    let res;
    try {
      res = await firstValueFrom(this.mid.get(`personas/${id}/complementarios`));
    } catch (error: any) {
      if (Number(error?.Status ?? error?.status) !== 404) throw error;
      return this.recuperar(id);
    }
    if (Number(res?.Status) === 404) return this.recuperar(id);
    const data = res?.Data;
    if (res?.Success === false || Number(res?.Status) >= 400 || data?.Tercero !== id) {
      throw new Error('Respuesta inválida de información complementaria');
    }
    const datos = {
      ...data,
      TipoPoblacion: opciones(data.TipoPoblacion),
      TipoDiscapacidad: opciones(data.TipoDiscapacidad)
    };
    const completo = datos.GrupoSanguineo?.Id && datos.Rh?.Id &&
      datos.TipoPoblacion.length && datos.TipoDiscapacidad.length && datos.Lugar?.Lugar?.CIUDAD;
    return { estado: completo ? 'existente' : 'parcial', datos };
  }

  private async recuperar(id: number): Promise<ConsultaComplementaria> {
    // Un 404 del MID también puede indicar una falla interna. Verificar antes de crear.
    const filtro = `?query=Activo:true,TerceroId.Id:${id}&sortby=Id&order=desc&limit=0`;
    const res = await firstValueFrom(forkJoin({
      persona: this.crud.get(`tercero/${id}`),
      registros: this.crud.get('info_complementaria_tercero' + filtro),
      seguridad: this.crud.get('seguridad_social_tercero' + filtro)
    }));
    const persona = res.persona?.Data ?? res.persona;
    if (persona?.Id !== id) throw new Error('No se pudo verificar el tercero');
    const datos: DatosComplementarios = { Tercero: id, TipoPoblacion: [], TipoDiscapacidad: [] };
    const [eps] = lista(res.seguridad);
    if (eps) {
      datos.EPS = eps.TerceroEntidadId;
      datos.FechaVinculacionEPS = eps.FechaInicioVinculacion;
    }
    for (const registro of lista(res.registros)) {
      const info: Opcion = registro.InfoComplementariaId;
      if (!idValido(info?.Id) || !idValido(info.GrupoInfoComplementariaId?.Id)) {
        throw new Error('No se pudo identificar el grupo de información complementaria');
      }
      if (info.Id === 42) datos.GrupoSisben ??= JSON.parse(registro.Dato).value;
      else if (info.Id === 319) datos.hermanosUnivesidad ??= registro.Dato;
      else if (info.Nombre === 'DOCUMENTO_SOPORTE_POBLACION') {
        datos.IdDocumentoPoblacion ??= JSON.parse(registro.Dato).value;
      } else if (info.Nombre === 'DOCUMENTO_SOPORTE_DISCAPACIDAD') {
        datos.IdDocumentoDiscapacidad ??= JSON.parse(registro.Dato).value;
      } else {
        switch (info.GrupoInfoComplementariaId.Id) {
          case 1: datos.TipoDiscapacidad.push(info); break;
          case 2: datos.EstadoCivil ??= info; break;
          case 3: datos.TipoPoblacion.push(info); break;
          case 7: datos.GrupoSanguineo ??= info; break;
          case 8: datos.Rh ??= info; break;
          case 1636: datos.OrientacionSexual ??= info; break;
          case 1637: datos.IdentidadGenero ??= info; break;
        }
      }
    }
    if (persona.LugarOrigen) {
      const lugarId = persona.LugarOrigen.Id ?? persona.LugarOrigen;
      if (!idValido(lugarId)) throw new Error('Lugar de origen inválido');
      const lugar = await firstValueFrom(this.ubicacion.get('relacion_lugares/jerarquia_lugar/' + lugarId));
      const jerarquia = lugar?.Data ?? lugar;
      if (!jerarquia?.CIUDAD?.Id) throw new Error('No se pudo verificar el lugar de origen');
      datos.Lugar = { Id: id, Lugar: jerarquia };
    }
    const parcial = datos.Lugar || tieneRegistros(datos);
    return { estado: parcial ? 'parcial' : 'nuevo', datos };
  }

  private async crear(body: object) {
    const res: any = await firstValueFrom(this.mid.post('personas/complementarios', body));
    if (!res?.Data || res.Success === false || Number(res.Status) >= 400) {
      throw new Error('No se pudo crear la información complementaria');
    }
  }

  async guardar(consulta: ConsultaComplementaria, formulario: any): Promise<void> {
    const id = consulta.datos.Tercero;
    const body = { ...formulario };
    delete body.Id; // RequestManager agrega /:Id al PUT si recibe esta propiedad.
    for (const campo of ['GrupoSanguineo', 'Rh']) {
      body[campo] = Number(body[campo]?.Id ?? body[campo]);
      if (!idValido(body[campo])) throw new Error('Grupo sanguíneo o RH inválido');
    }
    if (!idValido(id) || !idValido(body.Lugar?.Id)) throw new Error('Tercero o lugar inválido');
    for (const tipo of ['Poblacion', 'Discapacidad']) {
      const seleccion = opciones(body['Tipo' + tipo]);
      if (!seleccion.length) throw new Error('Selección incompleta');
      body['Tipo' + tipo] = seleccion;
      const campo = 'Comprobante' + tipo;
      if (!body[campo]?.Id || seleccion.every(item => item.Nombre === 'NO APLICA')) {
        delete body[campo];
      } else {
        body[campo] = { Id: body[campo].Id };
      }
    }

    const ruta = 'personas/complementarios';
    const previos = consulta.datos;
    // Si solo existe el lugar de origen, el POST ya lo actualiza en el tercero.
    if (!tieneRegistros(previos)) {
      await this.crear({ ...body, Tercero: id, TipoRelacionUbicacionEnte: 1 });
      return;
    }

    // El PUT del MID presupone registros previos para estos grupos.
    const faltantes: Record<string, unknown> = {};
    if (previos.GrupoSanguineo && !previos.Rh) {
      // El POST solo crea RH junto con grupo sanguíneo. Evitar duplicar el grupo.
      throw new Error('No se puede registrar el RH de forma independiente');
    }
    for (const campo of ['GrupoSanguineo', 'Rh', 'EstadoCivil', 'IdentidadGenero', 'OrientacionSexual'] as const) {
      if (!previos[campo] && body[campo]) faltantes[campo] = body[campo];
    }
    for (const campo of ['TipoPoblacion', 'TipoDiscapacidad'] as const) {
      if (!previos[campo].length) faltantes[campo] = body[campo];
    }
    if (Object.keys(faltantes).length) {
      await this.crear({ Tercero: id, ...faltantes });
    }
    const respuesta: any = await firstValueFrom(this.mid.put(ruta, { ...body, Ente: id }));
    if (!respuesta?.Data || respuesta.Success === false || Number(respuesta.Status) >= 400 || respuesta.Data.some?.((item: any) =>
      Array.isArray(item) && String(item[0]).startsWith('err '))) {
      throw new Error('El MID no completó la actualización');
    }
  }
}
