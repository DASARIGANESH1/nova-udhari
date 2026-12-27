#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm ci
mkdir -p .bin
cd .bin
curl -fsSL --retry 2 https://github.com/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-amd64.tar.xz -o auth.tar.xz
echo '99584134a45538a950f880ed53edc2a08164e08b1d5fd8c61afde968c856bb3f  auth.tar.xz' | sha256sum -c -
tar xf auth.tar.xz
curl -fsSL --retry 2 https://github.com/PostgREST/postgrest/releases/download/v18.0/postgrest-v18.0-linux-static-x86-64.tar.xz -o rest.tar.xz
echo '28729c0247706677e65ceeeea73f39601eddcd86006721593c888dc031e93776  rest.tar.xz' | sha256sum -c -
tar xf rest.tar.xz
