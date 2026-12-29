import { FormBuilder } from '@angular/forms';
import { of } from 'rxjs';
import { CrudInscripcionMultipleComponent } from './crud-inscripcion-multiple.component';

describe('CrudInscripcionMultipleComponent', () => {
  let component: CrudInscripcionMultipleComponent;
  let projectService: jasmine.SpyObj<any>;
  let inscriptionService: jasmine.SpyObj<any>;
  let inscriptionMidService: jasmine.SpyObj<any>;
  let calendarMidService: jasmine.SpyObj<any>;
  let popUpManager: jasmine.SpyObj<any>;

  const project = {
    Id: 101,
    Codigo: '101',
    NivelFormacionId: {
      Id: 10,
      Nombre: 'Pregrado',
      NivelFormacionPadreId: { Id: 1 },
    },
  };
  const calendarProject = {
    ProyectoId: 101,
    NombreProyecto: 'Programa de prueba',
    Proceso: [
      {
        Eventos: [
          {
            CodigoAbreviacion: 'INSCR',
            FechaFinEvento: '2026-12-31T23:59:59Z',
          },
          {
            CodigoAbreviacion: 'PAGO_INSC',
            FechaFinEvento: '2026-12-31',
          },
        ],
      },
    ],
  };

  function createComponent() {
    projectService = jasmine.createSpyObj('ProyectoAcademicoService', ['get']);
    inscriptionService = jasmine.createSpyObj('InscripcionService', [
      'get',
      'post',
    ]);
    inscriptionMidService = jasmine.createSpyObj('InscripcionMidService', [
      'get',
      'post',
    ]);
    calendarMidService = jasmine.createSpyObj('CalendarioMidService', ['get']);
    popUpManager = jasmine.createSpyObj('PopUpManager', [
      'showAlert',
      'showErrorAlert',
      'showErrorToast',
      'showInfoToast',
      'showSuccessAlert',
    ]);

    projectService.get.and.returnValue(of([project]));
    inscriptionService.get.and.returnValue(of([{ Id: 7, Nombre: 'Ordinaria' }]));
    inscriptionMidService.get.and.returnValue(
      of({ Data: { BOG: '2026-12-20T12:00:00-05:00' } })
    );
    calendarMidService.get.and.returnValue(
      of({ Success: true, Data: [calendarProject] })
    );

    const translate = {
      instant: jasmine.createSpy('instant').and.callFake((key: string) => key),
      onLangChange: { subscribe: jasmine.createSpy('subscribe') },
    };

    component = new CrudInscripcionMultipleComponent(
      projectService,
      popUpManager,
      translate as any,
      {} as any,
      {} as any,
      inscriptionService,
      {} as any,
      inscriptionMidService,
      calendarMidService,
      new FormBuilder()
    );
    component.preinscripcionForm = new FormBuilder().group({
      periodo: ['', []],
      nivel: ['', []],
      proyecto: ['', []],
      tipoInscripcion: ['', []],
    });
    component.periodos_activos = [{ Id: 2026, Year: 2026, Ciclo: 1 }] as any;
    component.periodo = { Id: 2026, Year: 2026, Ciclo: 1 } as any;
  }

  beforeEach(() => createComponent());

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('loads the type list after level and calendar, leaving project hidden', async () => {
    component.preinscripcionForm.patchValue({ periodo: 2026, nivel: 1 });

    await component.onSelectLevel();

    expect(calendarMidService.get).toHaveBeenCalledWith(
      'calendario-proyecto/calendario/proyecto?id-nivel=1&id-periodo=2026'
    );
    expect(inscriptionService.get).toHaveBeenCalledWith(
      'tipo_inscripcion?query=NivelId:1,Activo:true&sortby=NumeroOrden&order=asc&limit=0'
    );
    expect(component.showTipoInscripcion).toBeTrue();
    expect(component.showProyectoCurricular).toBeFalse();
    expect(component.tipo_inscripciones.length).toBe(1);
  });

  it('does not load types when the selected level has no calendar projects', async () => {
    component.preinscripcionForm.patchValue({ periodo: 2026, nivel: 1 });
    calendarMidService.get.and.returnValue(
      of({ Success: true, Data: [] })
    );

    await component.onSelectLevel();

    expect(inscriptionService.get).not.toHaveBeenCalled();
    expect(component.showTipoInscripcion).toBeFalse();
    expect(component.showProyectoCurricular).toBeFalse();
    expect(component.inscripcionProjects).toEqual([]);
  });

  it('reveals project only after a type is selected and clears a previous project', () => {
    component.preinscripcionForm.patchValue({
      proyecto: 101,
      tipoInscripcion: 7,
    });

    component.onSelectTipoInscripcion({ value: 7 });

    expect(component.preinscripcionForm.get('proyecto')?.value).toBe('');
    expect(component.showProyectoCurricular).toBeTrue();
  });

  it('keeps type selected when the chosen project has an active INSCR event', async () => {
    component.preinscripcionForm.patchValue({
      periodo: 2026,
      nivel: 1,
      tipoInscripcion: 7,
      proyecto: 101,
    });
    component.inscripcionProjects = [calendarProject];
    component.showTipoInscripcion = true;
    component.showProyectoCurricular = true;

    await component.onSelectProyecto();

    expect(component.preinscripcionForm.get('tipoInscripcion')?.value).toBe(7);
    expect(component.preinscripcionForm.get('proyecto')?.value).toBe(101);
    expect(component.showTipoInscripcion).toBeTrue();
  });

  it('clears an INSCR-expired project and prevents receipt generation', async () => {
    component.preinscripcionForm.patchValue({
      periodo: 2026,
      nivel: 1,
      tipoInscripcion: 7,
      proyecto: 101,
    });
    component.showTipoInscripcion = true;
    component.showProyectoCurricular = true;
    component.inscripcionProjects = [
      {
        ...calendarProject,
        Proceso: [
          {
            Eventos: [
              {
                CodigoAbreviacion: 'INSCR',
                FechaFinEvento: '2026-12-01T23:59:59Z',
              },
            ],
          },
        ],
      },
    ];

    await component.onSelectProyecto();

    expect(popUpManager.showAlert).toHaveBeenCalledWith(
      'GLOBAL.info',
      'inscripcion.no_fechas_inscripcion'
    );
    expect(component.preinscripcionForm.get('proyecto')?.value).toBe('');
    expect(component.preinscripcionForm.valid).toBeFalse();
    expect(component.showTipoInscripcion).toBeTrue();
  });

  it('clears and hides dependent selectors when the period changes', async () => {
    component.preinscripcionForm.patchValue({
      periodo: 2027,
      nivel: 1,
      tipoInscripcion: 7,
      proyecto: 101,
    });
    component.showProyectoCurricular = true;
    component.showTipoInscripcion = true;

    await component.onSelectPeriodo();

    expect(component.preinscripcionForm.value).toEqual({
      periodo: 2027,
      nivel: '',
      tipoInscripcion: '',
      proyecto: '',
    });
    expect(component.showNivel).toBeTrue();
    expect(component.showTipoInscripcion).toBeFalse();
    expect(component.showProyectoCurricular).toBeFalse();
  });

  it('clears type and project when the level changes', async () => {
    component.preinscripcionForm.patchValue({
      periodo: 2026,
      nivel: 1,
      tipoInscripcion: 7,
      proyecto: 101,
    });

    await component.onSelectLevel();

    expect(component.preinscripcionForm.get('tipoInscripcion')?.value).toBe('');
    expect(component.preinscripcionForm.get('proyecto')?.value).toBe('');
    expect(component.showProyectoCurricular).toBeFalse();
  });

  it('keeps the existing postgrad type exclusions', async () => {
    component.preinscripcionForm.patchValue({ nivel: 2 });
    inscriptionService.get.and.returnValue(
      of([
        { Id: 1, Nombre: 'Ordinaria' },
        { Id: 2, Nombre: 'Transferencia interna' },
        { Id: 3, Nombre: 'Transferencia externa' },
        { Id: 4, Nombre: 'Reingreso' },
      ])
    );

    await component.loadTipoInscripcion();

    expect(component.tipo_inscripciones.map((item: any) => item.Nombre)).toEqual(
      ['Ordinaria']
    );
  });

  it('sends the existing inscription payload and leaves receipt creation unchanged', async () => {
    component.preinscripcionForm.patchValue({
      periodo: 2026,
      nivel: 1,
      tipoInscripcion: 7,
      proyecto: 101,
    });
    component.projects = [project];
    component.inscripcionProjects = [calendarProject];
    component.info_persona_id = 44;
    component.info_info_persona = {
      NumeroIdentificacion: '123456',
      PrimerNombre: 'Ada',
      SegundoNombre: 'Lovelace',
      PrimerApellido: 'Test',
      SegundoApellido: 'Persona',
    } as any;
    component.tipoCupo = 0;
    localStorage.setItem(
      'id_token',
      `header.${btoa(JSON.stringify({ email: 'ada@example.test' }))}.signature`
    );
    spyOn(component, 'inscripcionNuevaPost').and.returnValue(
      Promise.resolve(true)
    );
    spyOn(component, 'loadInfoInscripcion').and.returnValue(
      Promise.resolve()
    );

    await component.generar_inscripcion();

    expect(component.inscripcionNuevaPost).toHaveBeenCalledWith({
      Id: 123456,
      Nombre: 'Ada Lovelace',
      Apellido: 'Test Persona',
      Correo: jasmine.any(String),
      PersonaId: 44,
      PeriodoId: 2026,
      Nivel: 1,
      ProgramaAcademicoId: 101,
      ProgramaAcademicoCodigo: 101,
      TipoInscripcionId: 7,
      Year: 2026,
      Periodo: 1,
      FechaPago: '31/12/2026',
      TipoCupo: 0,
    });
    localStorage.removeItem('id_token');
  });
});
