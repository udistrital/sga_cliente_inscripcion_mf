import { FormularioCaracteristica } from '../formulario-caracteristica';
import { LangChangeEvent } from '@ngx-translate/core';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ListService } from 'src/app/services/list.service';
import { UbicacionService } from 'src/app/services/ubicacion.service';
import { FORM_INFO_CARACTERISTICA_PREGRADO } from './form-info_caracteristica_pregrado';
import { Lugar } from 'src/app/models/informacion/lugar';
import { HttpErrorResponse } from '@angular/common/http';
// @ts-ignore
import Swal from 'sweetalert2/dist/sweetalert2';
import { MatSnackBar } from '@angular/material/snack-bar';

@Component({
    selector: 'ngx-crud-info-caracteristica_pregrado',
    templateUrl: './crud-info-caracteristica-pregrado.component.html',
    styleUrls: ['./crud-info-caracteristica-pregrado.component.scss'],
    standalone: false
})
export class CrudInfoCaracteristicaPregradoComponent extends FormularioCaracteristica {
  //config: ToasterConfig;
  info_caracteristica_id!: number;
  porcentaje!: number;

  @Input('info_caracteristica_id')
  set name(info_caracteristica_id: number) {
    this.info_caracteristica_id = info_caracteristica_id;
  }

  @Input('porcentaje')
  set valPorcentaje(porcentaje: number) {
    // this.porcentaje = porcentaje / 100 * 3;
    this.porcentaje = porcentaje / 100 * 2;
  }

  // tslint:disable-next-line: no-output-rename
  @Output('result') result: EventEmitter<any> = new EventEmitter();

  regInfoCaracteristica: any;
  paisSeleccionado: any;
  departamentoSeleccionado: any;
  mensaje_discapcidades: boolean = false;
  mensaje_poblacion: boolean = false;
  mensaje_poblacion_discapcidades: boolean = false;
  constructor(
    private listService: ListService,
    private snackBar: MatSnackBar,
    private ubicacionesService: UbicacionService,
  ) {
    super();
    this.formInfoCaracteristica = structuredClone(FORM_INFO_CARACTERISTICA_PREGRADO);
    this.translate.onLangChange.subscribe((event: LangChangeEvent) => {
      this.construirForm();
    });
    this.listService.findGrupoSanguineo();
    this.listService.findFactorRh();
    this.listService.findPais();
    this.listService.findTipoPoblacion();
    this.listService.findTipoDiscapacidad();
    this.listService.findEPS();
    this.loadLists();
  }

  construirForm() {
    this.formInfoCaracteristica.btn = this.translate.instant('GLOBAL.guardar');
    for (let i = 0; i < this.formInfoCaracteristica.campos.length; i++) {
      this.formInfoCaracteristica.campos[i].label = this.translate.instant('GLOBAL.' + this.formInfoCaracteristica.campos[i].label_i18n);
      this.formInfoCaracteristica.campos[i].placeholder = this.translate.instant('GLOBAL.placeholder_' + this.formInfoCaracteristica.campos[i].label_i18n);
    }
  }

  useLanguage(language: string) {
    this.translate.use(language);
  }

  getSeleccion(event: any) {
    if (event.nombre === 'PaisNacimiento') {
      this.paisSeleccionado = event.valor;
      this.loadOptionsDepartamentoNacimiento();
    } else if (event.nombre === 'DepartamentoNacimiento') {
      this.departamentoSeleccionado = event.valor;
      this.loadOptionsCiudadNacimiento();
    } else if (event.nombre === 'TipoDiscapacidad') {
        if (Array.isArray(event.valor) && event.valor.length > 0){

          this.formInfoCaracteristica.campos[this.getIndexForm('ComprobanteDiscapacidad')].ocultar =
          !((event.valor.filter((data: any) => data.Nombre !== 'NO APLICA')).length > 0);
  
          if ((event.valor.filter((data: any) => data.Nombre !== 'NO APLICA')).length > 0) {
            this.mensaje_discapcidades = true;
          } else {
            this.mensaje_discapcidades = false;
          }
    
          this.mensaje_poblacion_discapcidades = this.mensaje_discapcidades && this.mensaje_poblacion;
    
          if (this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].valor.length === 0) {
            this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].valor = this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].opciones.filter((data: any) => data.Nombre === 'NO APLICA');
          } else if (this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].valor.length > 1) {
            this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].valor = this.formInfoCaracteristica.campos[this.getIndexForm('TipoDiscapacidad')].valor.filter((data: any) => data.Nombre !== 'NO APLICA');
          }

        } 
    } else if (event.nombre === 'TipoPoblacion') {
      if (Array.isArray(event.valor) && event.valor.length > 0){
        this.formInfoCaracteristica.campos[this.getIndexForm('ComprobantePoblacion')].ocultar =
        !((event.valor.filter((data: any) => data.Nombre !== 'NO APLICA')).length > 0);

        if ((event.valor.filter((data: any) => data.Nombre !== 'NO APLICA')).length > 0) {
          this.mensaje_poblacion = true;
        } else {
          this.mensaje_poblacion = false;
        }

        this.mensaje_poblacion_discapcidades = this.mensaje_discapcidades && this.mensaje_poblacion;

        if (this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].valor.length === 0) {
          this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].valor = this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].opciones.filter((data: any) => data.Nombre === 'NO APLICA');
        } else if (this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].valor.length > 1) {
          this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].valor = this.formInfoCaracteristica.campos[this.getIndexForm('TipoPoblacion')].valor.filter((data: any) => data.Nombre !== 'NO APLICA');
        }

      }
    }
  }

  loadOptionsDepartamentoNacimiento(): void {
    let consultaHijos: Array<any> = [];
    const departamentoNacimiento: Array<any> = [];
    if (this.paisSeleccionado) {
      this.ubicacionesService.get('relacion_lugares?query=LugarPadreId__Id:' + this.paisSeleccionado.Id +
        ',LugarHijoId__Activo:true&limit=0&order=asc&sortby=LugarHijoId__Nombre').subscribe(res => {
          if (res !== null) {
            consultaHijos = <Array<Lugar>>res;
            for (let i = 0; i < consultaHijos.length; i++) {
              departamentoNacimiento.push(consultaHijos[i].LugarHijoId);
            }
          }
          this.formInfoCaracteristica.campos[this.getIndexForm('DepartamentoNacimiento')].opciones = departamentoNacimiento;
        },
          (error: HttpErrorResponse) => {
            Swal.fire({
              icon: 'error',
              title: error.status + '',
              text: this.translate.instant('ERROR.' + error.status),
              footer: this.translate.instant('GLOBAL.cargar') + '-' +
                this.translate.instant('GLOBAL.info_caracteristica') + '|' +
                this.translate.instant('GLOBAL.departamento_nacimiento'),
              confirmButtonText: this.translate.instant('GLOBAL.aceptar'),
            });
          });
    }
  }

  loadOptionsCiudadNacimiento(): void {
    let consultaHijos: Array<any> = [];
    const ciudadNacimiento: Array<any> = [];
    if (this.departamentoSeleccionado) {
      this.ubicacionesService.get('relacion_lugares?query=LugarPadreId__Id:' + this.departamentoSeleccionado.Id
        + ',LugarHijoId__Activo:true&limit=0&order=asc&sortby=LugarHijoId__Nombre')
        .subscribe(res => {
          if (res !== null) {
            consultaHijos = <Array<Lugar>>res;
            for (let i = 0; i < consultaHijos.length; i++) {
              ciudadNacimiento.push(consultaHijos[i].LugarHijoId);
            }
          }
          this.formInfoCaracteristica.campos[this.getIndexForm('Lugar')].opciones = ciudadNacimiento;
        },
          (error: HttpErrorResponse) => {
            Swal.fire({
              icon: 'error',
              title: error.status + '',
              text: this.translate.instant('ERROR.' + error.status),
              footer: this.translate.instant('GLOBAL.cargar') + '-' +
                this.translate.instant('GLOBAL.info_caracteristica') + '|' +
                this.translate.instant('GLOBAL.ciudad_nacimiento'),
              confirmButtonText: this.translate.instant('GLOBAL.aceptar'),
            });
          });
    }
  }

  getIndexForm(nombre: String): number {
    for (let index = 0; index < this.formInfoCaracteristica.campos.length; index++) {
      const element = this.formInfoCaracteristica.campos[index];
      if (element.nombre === nombre) {
        return index
      }
    }
    return 0;
  }

  cargarDocs(files: any) {
    return new Promise((resolve, reject) => {
      files.forEach((file: any) => {
        const filesll = []
        filesll.push(file)
        this.newNuxeoService.get(filesll).subscribe(
          response => {
            const filesResponse = <Array<any>>response;
            if (Object.keys(filesResponse).length === filesll.length) {
              filesResponse.forEach(fileR => {
                if (fileR['Id'] === this.formInfoCaracteristica.ComprobantePoblacion) {
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobantePoblacion')].urlTemp = fileR.url;
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobantePoblacion')].valor = fileR.url;
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobantePoblacion')].ocultar = false;
                } else if (fileR['Id'] === this.formInfoCaracteristica.ComprobanteDiscapacidad) {
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobanteDiscapacidad')].urlTemp = fileR.url;
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobanteDiscapacidad')].valor = fileR.url;
                  this.formInfoCaracteristica.campos[this.getIndexForm('ComprobanteDiscapacidad')].ocultar = false;
                }
              })
            }
          },
          (error: HttpErrorResponse) => {
            reject(error);
            Swal.fire({
              icon: 'error',
              title: error.status + '',
              text: this.translate.instant('ERROR.' + error.status),
              footer: this.translate.instant('GLOBAL.cargar') + '-' +
                this.translate.instant('GLOBAL.experiencia_laboral') + '|' +
                this.translate.instant('GLOBAL.soporte_documento'),
              confirmButtonText: this.translate.instant('GLOBAL.aceptar'),
            });
          });
      });
      resolve(true);
    });
  }

  setPercentage(event: any) {
    if (event > 1 || this.porcentaje > 1) {
      setTimeout(() => {
        this.result.emit(1);
      });
    } else if (event < this.porcentaje) {
      setTimeout(() => {
        this.result.emit(this.porcentaje);
      });
    } else {
      setTimeout(() => {
        this.result.emit(event);
      });
    }
  }
}
