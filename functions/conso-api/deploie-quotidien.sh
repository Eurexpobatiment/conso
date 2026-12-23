#!/bin/bash
# Redéploie conso-quotidien (DJU du matin, vigilance et prévisions) puis lance un relevé. Dans Cloud Shell :
#   cd ~/conso && git pull -q && bash functions/conso-api/deploie-quotidien.sh
cd "$(dirname "$0")" || exit 1
gcloud functions deploy conso-quotidien --project=equipe-batiment --gen2 --region=europe-west9 --runtime=nodejs22 --source=. --entry-point=quotidien \
  --trigger-topic=conso-quotidien --memory=256Mi --max-instances=1 --timeout=300s --set-secrets=METEO_CLE=meteo-cle:latest --quiet > /tmp/deploiement.txt 2>&1 \
  || { tail -20 /tmp/deploiement.txt; echo ECHEC; exit 1; }
gcloud scheduler jobs run conso-previsions --project=equipe-batiment --location=europe-west1 && echo OK-DEPLOIEMENT
