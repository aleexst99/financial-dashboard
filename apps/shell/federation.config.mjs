import { withNativeFederation, shareAll } from '@angular-architects/native-federation/config';

// Material entry points that only the remotes use. The shell has to provide them too:
// Material shares injection tokens across entry points, and if a remote brought its own
// copy, those tokens would be duplicated and form fields would not find their control.
const remoteOnlyMaterial = ['@angular/material/progress-bar', '@angular/material/select'];

export default withNativeFederation({
  name: 'shell',


  shared: {
    ...shareAll(
      { singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package' },
      {
        overrides: {
          // includeSecondaries is an opt-out of ignoreUnusedDeps, so all of
          // @angular/core is shared to prevent mismatches.
          '@angular/core': { singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package', includeSecondaries: { keepAll: true } },
        },
      },
    ),
    ...Object.fromEntries(
      remoteOnlyMaterial.map((entry) => [
        entry,
        // includeSecondaries keeps the entry even though the shell does not import it.
        { singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package', includeSecondaries: true },
      ]),
    ),
    // Locale data is a secondary entry point that shareAll leaves out.
    '@angular/common/locales/es': { singleton: true, strictVersion: true, requiredVersion: 'auto', build: 'package' },
  },

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
    // Add further packages you don't need at runtime
  ],

  // Please read our FAQ about sharing libs:
  // https://shorturl.at/jmzH0

  features: {
    // ignoreUnusedDeps is enabled by default now
    // ignoreUnusedDeps: true,

    // Opt-in: groups chunks in remoteEntry.json for smaller metadata file
    denseChunking: true
  }
});
