/**
 * Consommations Halls – enregistrement dans Google Drive des rapports PDF faits dans l'appli
 * Fichier à AJOUTER au projet Apps Script de l'appli (nom : Drive), en DERNIER dans la liste des fichiers
 * (après Api.gs et Firebase.gs). Il ne modifie aucun autre fichier.
 *
 * Le PDF est fabriqué sur l'appareil (avec le choix des chapitres) ; le script ne fait que le déposer dans Drive :
 *   <dossier du classeur> / Rapports Consommations Halls / Rapports salons   (rapports salon)
 *                                                        / Rapports PV       (rapports PV)
 * Pour utiliser un autre dossier : Paramètres du projet › Propriétés du script, CONSO_DRIVE_DOSSIER = identifiant
 * du dossier (la fin de son adresse Drive). Les sous-dossiers « Rapports salons » et « Rapports PV » y sont créés.
 * Un rapport du même nom déjà présent est mis à la corbeille et remplacé (pas de doublons).
 *
 * Après l'ajout : Déployer › Gérer les déploiements › modifier le déploiement existant › Nouvelle version
 * (garder la même adresse /exec, sinon l'appli ne le trouve plus).
 */

var DRV_RACINE = 'Rapports Consommations Halls';
var DRV_SOUS = { salon: 'Rapports salons', pv: 'Rapports PV' };

/** Appelée par l'appli : nom du fichier, contenu PDF en base64, genre 'salon' ou 'pv' → { url, dossier, nom, dossierUrl } */
function enregistrerPdfDrive(nom, b64, genre) {
  nom = String(nom || '').replace(/[\\\/:*?"<>|]+/g, '-').trim();
  if (!nom) throw new Error('Nom du rapport manquant.');
  if (!/\.pdf$/i.test(nom)) nom += '.pdf';
  if (!b64 || typeof b64 !== 'string') throw new Error('Rapport PDF vide.');
  var octets = Utilities.base64Decode(b64);
  if (octets.length < 100 || String.fromCharCode(octets[0], octets[1], octets[2], octets[3]) !== '%PDF') throw new Error('Le fichier reçu n\'est pas un PDF.');

  var dossier = drvDossier_(DRV_SOUS[genre] || DRV_SOUS.salon);
  var ex = dossier.getFilesByName(nom);
  while (ex.hasNext()) ex.next().setTrashed(true);
  var f = dossier.createFile(Utilities.newBlob(octets, 'application/pdf', nom));
  return { url: f.getUrl(), nom: nom, dossier: dossier.getName(), dossierUrl: dossier.getUrl() };
}

function drvDossier_(sous) {
  var id = PropertiesService.getScriptProperties().getProperty('CONSO_DRIVE_DOSSIER');
  var base;
  if (id) base = DriveApp.getFolderById(id.trim());
  else {
    var parent = null;
    try {
      var ss = SpreadsheetApp.getActive();
      var ps = ss && DriveApp.getFileById(ss.getId()).getParents();
      if (ps && ps.hasNext()) parent = ps.next();
    } catch (e) { console.warn('Dossier du classeur : ' + e); }
    base = drvSous_(parent || DriveApp.getRootFolder(), DRV_RACINE);
  }
  return drvSous_(base, sous);
}
function drvSous_(parent, nom) {
  var it = parent.getFoldersByName(nom);
  return it.hasNext() ? it.next() : parent.createFolder(nom);
}

/* fonction appelable par l'appli Firebase */
(function () {
  if (typeof PWA_ECRITURE !== 'undefined' && PWA_ECRITURE.indexOf('enregistrerPdfDrive') < 0) PWA_ECRITURE.push('enregistrerPdfDrive');
})();
