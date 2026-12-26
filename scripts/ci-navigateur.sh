#!/usr/bin/env bash
# CI : installe un navigateur de Playwright et ses paquets système. Usage : bash scripts/ci-navigateur.sh chromium
# 30 à 45 s d'habitude. Un téléchargement bloqué usait la limite de la tâche (24/12, et 16 min le 25/12) : il est coupé
# au bout de 3 min, et recommencé, trois essais au plus.
set -uo pipefail
navigateur=${1:?navigateur attendu : chromium, firefox ou webkit}
limite=${LIMITE:-180}
# Source apt Microsoft retirée : elle répond parfois 403 et fait échouer l'installation (docs/tech/ci-etapes-rouges.md)
sudo rm -f /etc/apt/sources.list.d/microsoft-prod.*
for essai in 1 2 3; do
  timeout -k 10 "$limite" pnpm --filter @flowdsiml/web exec playwright install --with-deps "$navigateur" && exit 0
  echo "::warning::Installation de $navigateur : essai $essai sans résultat"
  # Une installation coupée peut laisser apt en route et son verrou posé
  sudo pkill -x apt-get || true
  sudo dpkg --configure -a || true
  # Miroir Azure lent (26/12 : quelques dizaines de Ko/s, trois essais perdus) : les essais suivants passent par Ubuntu
  if [ -f /etc/apt/apt-mirrors.txt ] && grep -v azure /etc/apt/apt-mirrors.txt | grep -q '^http'; then
    sudo sed -i '/azure/d' /etc/apt/apt-mirrors.txt
  fi
done
echo "::error::Installation de $navigateur : trois essais sans résultat"
exit 1
