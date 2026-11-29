import { Module } from '@nestjs/common';

import { ComeetFormFiller } from './fillers/comeet-form.filler.js';
import { GreenhouseFormFiller } from './fillers/greenhouse-form.filler.js';
import { LeverFormFiller } from './fillers/lever-form.filler.js';
import type { IFormFiller } from './interfaces/form-filler.interface.js';
import { ApplyFormRepository } from './repositories/apply-form.repository.js';
import { ApplyBrowserService } from './services/apply-browser.service.js';
import { ApplyFormService } from './services/apply-form.service.js';
import { FormFillerRegistry } from './services/form-filler.registry.js';

/**
 * Filling in the application forms of Greenhouse, Lever and Comeet in a visible browser on the owner's machine, by
 * code, never sent
 */
@Module({
  providers: [
    ComeetFormFiller,
    GreenhouseFormFiller,
    LeverFormFiller,
    {
      provide: FormFillerRegistry,
      inject: [ComeetFormFiller, GreenhouseFormFiller, LeverFormFiller],
      useFactory: (...fillers: IFormFiller[]) => new FormFillerRegistry(fillers)
    },
    ApplyFormRepository,
    ApplyBrowserService,
    ApplyFormService
  ],
  exports: [ApplyFormService]
})
export class ApplyFormModule {}
