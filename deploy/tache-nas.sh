#!/bin/sh
# ============================================================
#  nns — mise à jour du site sur le NAS Synology
#
#  À coller tel quel dans une tâche planifiée DSM
#  (Panneau de configuration > Planificateur de tâches >
#   Créer > Tâche planifiée > Script défini par l'utilisateur,
#   utilisateur : root).
#  La tâche est DÉSACTIVÉE (pas de répétition, pour laisser les
#  disques hiberner) : on la lance à la main avec « Exécuter »
#  après chaque push sur main.
#
#  1er passage : crée une clé de déploiement (lecture seule) et
#                publie sa partie PUBLIQUE dans le site, le temps
#                qu'elle soit ajoutée au dépôt GitHub.
#  Ensuite     : récupère la dernière version du dépôt et copie
#                le dossier site/ dans /volume1/web/nns, sans
#                jamais toucher au classement (api/data).
# ============================================================

DEPOT_GIT="git@github.com:MaximeVDA/nns.git"
DEPOT=/volume1/nns-depot          # copie du dépôt, HORS du dossier web (jamais servie)
SITE=/volume1/web/nns             # dossier publié par Web Station
CLE=/root/.ssh/nns_deploy

GIT=$(command -v git || ls /var/packages/Git/target/bin/git 2>/dev/null || ls /usr/local/bin/git 2>/dev/null)
[ -n "$GIT" ] || { echo "git introuvable (paquet Git Server installé ?)"; exit 1; }

mkdir -p /root/.ssh && chmod 700 /root/.ssh
if [ ! -f "$CLE" ]; then
  ssh-keygen -q -t ed25519 -N "" -f "$CLE" -C "nns-nas-deploy"
fi
export GIT_SSH_COMMAND="ssh -i $CLE -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

# Premier clonage
if [ ! -d "$DEPOT/.git" ]; then
  if ! "$GIT" clone -q "$DEPOT_GIT" "$DEPOT" 2>/dev/null; then
    # clé pas encore autorisée sur GitHub : on expose la clé PUBLIQUE (non secrète) pour l'ajouter
    cp "$CLE.pub" "$SITE/cle-depot.txt" && chmod 644 "$SITE/cle-depot.txt"
    echo "En attente : ajouter la clé publique au dépôt GitHub (deploy key)."
    exit 0
  fi
  FORCE=1
fi

cd "$DEPOT" || exit 1
"$GIT" fetch -q origin main || { echo "fetch impossible"; exit 1; }
if [ -n "$FORCE" ] || [ "$("$GIT" rev-parse HEAD)" != "$("$GIT" rev-parse origin/main)" ]; then
  "$GIT" reset -q --hard origin/main
  # -rlt : pas de chmod/chown, pour garder les droits (ACL) du dossier partagé
  rsync -rlt --delete --exclude 'api/data/' "$DEPOT/site/" "$SITE/"
  mkdir -p "$SITE/api/data"
  rm -f "$SITE/cle-depot.txt"
  echo "$(date '+%F %T') nns mis à jour : $("$GIT" log -1 --format='%h %s')"
fi
