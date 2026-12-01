const helpDialog = document.getElementById('help-dialog');

document.getElementById('help-open').addEventListener('click', () => helpDialog.showModal());
document.getElementById('help-close').addEventListener('click', () => helpDialog.close());
