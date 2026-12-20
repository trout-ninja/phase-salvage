// Project Pages URLs include the repository name as the first path component.
// Set this on a custom domain if the site and its source have different owners.
const customRepository = '';
const suffix = '.github.io';
const host = location.hostname.toLowerCase();
const owner = host.endsWith(suffix) ? host.slice(0, -suffix.length) : '';
const path = location.pathname.split('/').filter(Boolean);
const repo = path.length > 1 ? path[0] : host;
const pagesRepository = /^[a-z\d-]+$/.test(owner) && /^[\w.-]+$/.test(repo)
  ? 'https://github.com/' + owner + '/' + repo : '';
for (const link of document.querySelectorAll('[data-source-repo]')) {
  link.href = customRepository || pagesRepository || './README.md';
  if (!(customRepository || pagesRepository)) link.textContent = 'Open the source guide (README.md)';
}
