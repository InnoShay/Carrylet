# Rules not converted

Written by `pnpm run rules`.

- `curl-auth-header`: has nested repeats
- `curl-auth-user`: has nested repeats
- `freemius-secret-key`: only applies to named files
- `generic-api-key`: covered by the engine's own "maybe" check, which asks before masking
- `hashicorp-tf-password`: only applies to named files
- `kubernetes-secret-yaml`: only applies to named files
- `nuget-config-password`: only applies to named files
- `pkcs12-file`: only applies to named files
- `slack-user-token`: has nested repeats
