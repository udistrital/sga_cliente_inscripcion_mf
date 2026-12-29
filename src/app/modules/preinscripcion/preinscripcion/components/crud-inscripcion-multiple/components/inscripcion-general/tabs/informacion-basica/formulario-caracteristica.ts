import { Directive, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { IAppState } from 'src/app/utils/reducers/app.state';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, timeout } from 'rxjs';
import momentTimezone from 'moment-timezone';
import Swal from 'sweetalert2';
import { PopUpManager } from 'src/app/managers/popUpManager';
import { ConsultaComplementaria, InformacionComplementariaService } from 'src/app/services/informacion-complementaria.service';
import { NewNuxeoService } from 'src/app/services/new_nuxeo.service';
import { UserService } from 'src/app/services/users.service';

@Directive()
export abstract class FormularioCaracteristica implements OnInit {
  protected readonly translate = inject(TranslateService);
  protected readonly newNuxeoService = inject(NewNuxeoService);
  private readonly usuarios = inject(UserService);
  private readonly mensajes = inject(PopUpManager);
  private readonly complementaria = inject(InformacionComplementariaService);
  private consulta?: ConsultaComplementaria;
  private guardando = false;

  formInfoCaracteristica: any;
  info_caracteristica?: Record<string, any>;
  errorCarga = '';
  cargando = true;
  abstract construirForm(): void;
  abstract cargarDocs(files: any[]): Promise<unknown>;

  protected loadLists() {
    inject(Store<IAppState>).pipe(takeUntilDestroyed()).subscribe(list => {
      const catalogos: Record<string, unknown> = {
        PaisNacimiento: list.listPais[0],
        TipoPoblacion: list.listTipoPoblacion[0],
        TipoDiscapacidad: list.listTipoDiscapacidad[0],
        GrupoSanguineo: list.listGrupoSanguineo[0],
        Rh: list.listFactorRh[0],
        EPS: list.listEPS?.[0]
      };
      for (const campo of this.formInfoCaracteristica.campos) {
        const opciones = catalogos[campo.nombre];
        if (!Array.isArray(opciones) || !opciones.length || campo.opciones === opciones) continue;
        // Si el catálogo llega después del modelo, enlazar las opciones por Id una sola vez.
        const guardado = this.info_caracteristica?.[campo.nombre];
        if (!campo.opciones?.length && guardado) {
          campo.valor = Array.isArray(guardado)
            ? opciones.filter(opcion => guardado.some(item => item.Id === opcion.Id))
            : opciones.find(opcion => opcion.Id === guardado.Id);
        }
        campo.opciones = opciones;
      }
    });
  }

  ngOnInit() {
    this.construirForm();
    void this.loadInfoCaracteristica();
  }

  async loadInfoCaracteristica() {
    this.cargando = true;
    this.errorCarga = '';
    this.consulta = undefined;
    this.info_caracteristica = undefined;
    for (const campo of this.formInfoCaracteristica.campos) {
      if (campo.etiqueta === 'file') {
        delete campo.File;
        delete campo.urlTemp;
        delete campo.url;
        delete campo.valor;
        delete campo.estadoDoc;
      }
    }
    try {
      const id = await this.usuarios.getPersonaId();
      const consulta = await this.complementaria.consultar(id);
      const datos = consulta.datos;
      if (datos.GrupoSanguineo && !datos.Rh) {
        this.errorCarga = 'GLOBAL.rh_incompleto';
        return;
      }
      if (consulta.estado !== 'nuevo') {
        const lugar = datos.Lugar?.Lugar;
        const modelo: Record<string, any> = {
          ...datos,
          Ente: id,
          TipoRelacionUbicacionEnte: 1,
          IdLugarEnte: datos.Lugar?.Id,
          PaisNacimiento: lugar?.['PAIS'],
          DepartamentoNacimiento: lugar?.['DEPARTAMENTO'] ?? lugar?.['CIUDAD'],
          Lugar: lugar?.['DEPARTAMENTO'] ? lugar['CIUDAD'] : lugar?.['LOCALIDAD'],
          FechaVinculacionEPS: datos.FechaVinculacionEPS
            ? momentTimezone.tz(datos.FechaVinculacionEPS, 'America/Bogota').toDate() : undefined,
          NumeroHermanos: datos.hermanosUnivesidad != null ? Number(datos.hermanosUnivesidad) : undefined
        };
        // El formulario dinámico intenta leer .Id incluso si el valor es undefined.
        for (const key of Object.keys(modelo)) {
          if (modelo[key] == null) delete modelo[key];
        }
        for (const campo of this.formInfoCaracteristica.campos) {
          if (campo.etiqueta === 'selectmultiple') campo.opciones ??= [];
          if (['DepartamentoNacimiento', 'Lugar'].includes(campo.nombre)) {
            campo.valor = modelo[campo.nombre];
            campo.opciones = campo.valor ? [campo.valor] : [];
          }
          if (['GrupoSisben', 'FechaVinculacionEPS', 'NumeroHermanos'].includes(campo.nombre)) {
            campo.valor = modelo[campo.nombre];
          }
        }
        this.info_caracteristica = modelo;
        this.formInfoCaracteristica.ComprobantePoblacion = datos.IdDocumentoPoblacion;
        this.formInfoCaracteristica.ComprobanteDiscapacidad = datos.IdDocumentoDiscapacidad;
        const files = [datos.IdDocumentoPoblacion, datos.IdDocumentoDiscapacidad]
          .filter(id => Number(id) > 0).map(Id => ({ Id, key: 'Documento' }));
        if (files.length) await this.cargarDocs(files);
      }
      this.consulta = consulta;
    } catch {
      this.errorCarga = 'GLOBAL.error_consulta_complementaria';
    } finally {
      this.cargando = false;
    }
  }

  async validarForm(event: any) {
    if (!event.valid || !this.consulta || this.guardando) return;
    this.guardando = true;
    const nuevo = this.consulta.estado === 'nuevo';
    const datos = this.consulta.datos;
    const formulario = { ...event.data.InfoCaracteristica };
    let escrituraIniciada = false;
    try {
      const confirmacion = await Swal.fire({
        title: this.translate.instant(nuevo ? 'GLOBAL.crear' : 'GLOBAL.actualizar'),
        text: this.translate.instant(nuevo ? 'inscripcion.crear' : 'inscripcion.update'),
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: this.translate.instant('GLOBAL.aceptar'),
        cancelButtonText: this.translate.instant('GLOBAL.cancelar')
      });
      if (!confirmacion.isConfirmed) return;
      for (const tipo of ['Poblacion', 'Discapacidad'] as const) {
        const campo = 'Comprobante' + tipo;
        const file = formulario[campo]?.file;
        let id = datos[`IdDocumento${tipo}`];
        if (file) {
          const [respuesta]: any[] = await firstValueFrom(this.newNuxeoService.uploadFiles([
            { IdDocumento: 64, nombre: campo, file }
          ]).pipe(timeout(60000)));
          id = respuesta?.res?.Id;
          if (!id) throw new Error('No se pudo guardar el soporte');
        }
        formulario[campo] = id ? { Id: id } : undefined;
      }
      escrituraIniciada = true;
      await this.complementaria.guardar(this.consulta, formulario);
      await this.mensajes.showSuccessAlert(this.translate.instant(nuevo ? 'inscripcion.guardar' : 'inscripcion.actualizar'));
      await this.loadInfoCaracteristica();
      if (!nuevo) this.mensajes.showToast('info', this.translate.instant('inscripcion.cambiar_tab'));
    } catch {
      this.mensajes.showAlert('', this.translate.instant('GLOBAL.error_guardar_complementaria'));
      // Si una escritura parcial falló, volver a verificar antes del siguiente intento.
      if (escrituraIniciada) {
        try {
          this.consulta = await this.complementaria.consultar(datos.Tercero);
        } catch {
          this.consulta = undefined;
          this.errorCarga = 'GLOBAL.error_consulta_complementaria';
        }
      }
    } finally {
      this.guardando = false;
    }
  }
}
