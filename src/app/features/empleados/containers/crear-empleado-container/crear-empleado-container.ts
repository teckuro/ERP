import { Component } from '@angular/core';

import { FormEmpleadoComponent } from '../../components/form-empleado/form-empleado';

@Component({
  selector: 'app-crear-empleado-container',
  imports: [FormEmpleadoComponent],
  templateUrl: './crear-empleado-container.html',
  styleUrl: './crear-empleado-container.css',
})
export class CrearEmpleadoContainer {}
