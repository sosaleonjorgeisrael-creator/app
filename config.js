// Configuración de la app del taller. Si algún día cambia la dirección de la puerta (Api.gs), se cambia aquí.
window.TALLER_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbzglnIBFd99TWk2Vw2XjgZQ_fwXenYtztqyVutff4FQmD2ffa1BoM5Jurke3mEQP2j-UQ/exec',
  NOMBRE: 'Taller ELAM Pachuca',
  VERSION_APP: '0.4 (9b-9c)',
  // Encabezado y texto legal del PDF de recepción (tomados del formato de recepción ELAM). Se pueden cambiar aquí.
  EMPRESA: {
    RAZON_SOCIAL: 'ENSAMBLADORA LATINOAMERICANA DE MOTORES SAPI DE CV',
    DATOS: 'R.F.C.: ELM170817QG5 · Carretera México–Pachuca Km 76+000, C.P. 42191, Zapotlán de Juárez, Hidalgo',
    LEYENDA: 'El vehículo descrito queda depositado en los talleres para los trabajos de mantenimiento y/o reparación solicitados. ' +
      'Se autoriza su prueba o inspección dentro de los límites de esta ciudad. La Empresa no se hace responsable por daños al ' +
      'vehículo por causas de fuerza mayor ni por artículos olvidados en él que no se hayan entregado para su custodia en la ' +
      'gerencia de Servicio. La unidad se entrega sin servicio de lavado, el cual no genera ningún costo.',
    AUTORIZACION: 'Garantizo ser el dueño y autorizo el trabajo descrito, junto con las refacciones y materiales necesarios.'
  }
};
