import {TUI_CHEVRON} from '@taiga-ui/kit/directives/chevron';
import {provideHttpClient} from '@angular/common/http';
import { provideEventPlugins } from "@taiga-ui/event-plugins";
import { provideAnimations } from "@angular/platform-browser/animations";
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';


export const appConfig: ApplicationConfig = {
  providers: [
    {provide: TUI_CHEVRON, useValue: '/services/chevron.svg'},
    provideHttpClient(),
        provideAnimations(),
        provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
        provideEventPlugins()
    ]
};