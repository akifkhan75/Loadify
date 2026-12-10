import { applyDecorators } from '@nestjs/common';
import { IsNumber, Max, Min } from 'class-validator';

export const IsLat = () => applyDecorators(IsNumber({ allowNaN: false, allowInfinity: false }), Min(-90), Max(90));
export const IsLng = () => applyDecorators(IsNumber({ allowNaN: false, allowInfinity: false }), Min(-180), Max(180));
