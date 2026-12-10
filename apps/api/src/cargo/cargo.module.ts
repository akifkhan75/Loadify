import { Module } from '@nestjs/common';
import { CargoController } from './cargo.controller.js';
import { CargoService } from './cargo.service.js';

@Module({
  controllers: [CargoController],
  providers: [CargoService]
})
export class CargoModule {}
