<?php
// Thèmes (DBHub par défaut, Kawaii, Oktoberfest, …) : déclare les CSS via css() (désactive dark.css d'Adminer)
// et charge le sélecteur de thème, précédé des scripts propres à certains thèmes.
class AdminerKawaiiTheme {
	// theme/*.$ext par ordre alphabétique, $first en tête et $last en fin s'ils existent :
	// pour ajouter un thème, il suffit de déposer ses fichiers dans theme/.
	private function files($ext, $first = '', $last = '') {
		$dir = __DIR__ . '/../theme/';
		$files = array_diff(array_map('basename', glob($dir . '*.' . $ext) ?: []), [$first, $last]);
		sort($files);
		return array_merge($first && is_file($dir . $first) ? [$first] : [], $files, $last && is_file($dir . $last) ? [$last] : []);
	}

	private function version($file) {
		$path = __DIR__ . '/../theme/' . $file;
		return is_file($path) ? filemtime($path) : 0;
	}

	// 'light' : Adminer n'ajoute pas son dark.css, les thèmes gèrent eux-mêmes leur apparence.
	function css() {
		$files = [];
		foreach ($this->files('css', 'base.css') as $file) {
			$files['theme/' . $file . '?v=' . $this->version($file)] = 'light';
		}
		return $files;
	}

	// switcher.js en dernier : il lit au chargement les thèmes déclarés par les autres scripts, et la liste des thèmes
	// installés (theme/*.css), pour ne proposer qu'eux.
	// Ne rien retourner : retourner une valeur non nulle interromprait head() des plugins suivants.
	function head($dark = null) {
		$themes = array_map(function ($file) { return basename($file, '.css'); }, array_diff($this->files('css'), ['base.css']));
		echo "<meta name='kawaii-themes' content='" . htmlspecialchars(implode(' ', $themes), ENT_QUOTES) . "'>\n";
		// Écran d'accueil d'iOS : notre icône PNG. Adminer déclare ensuite son logo SVG, qu'iOS n'affiche pas
		// (il prendrait une capture de la page) : on le retire une fois la page lue.
		echo "<meta name='apple-mobile-web-app-title' content='Adminer'>\n";
		if ($v = $this->version('pwa/apple-touch-icon.png')) {
			echo "<link rel='apple-touch-icon' sizes='180x180' href='theme/pwa/apple-touch-icon.png?v=$v'>\n";
			echo \Adminer\script("document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('link[rel=\"apple-touch-icon\"]:not([sizes])').forEach(l => l.remove()));");
		}
		foreach ($this->files('js', '', 'switcher.js') as $file) {
			echo \Adminer\script_src('theme/' . $file . '?v=' . $this->version($file));
		}
	}

	// Appli installable : le manifeste d'Adminer, sans barre de navigateur (« minimal-ui » ouvre Safari sur iOS) et avec
	// des icônes PNG (iOS et Android n'installent pas son logo SVG), si theme/pwa/ est installé.
	// Rien hors ligne : le service worker d'Adminer reste le sien.
	function manifest() {
		$manifest = (new \Adminer\Adminer)->manifest();
		$manifest['display'] = 'standalone';
		if ($this->version('pwa/icon-192.png') && $this->version('pwa/icon-512.png')) {
			$icon = function ($size, $purpose) {
				return ['src' => "theme/pwa/icon-$size.png?v=" . $this->version("pwa/icon-$size.png"), 'sizes' => "{$size}x$size", 'type' => 'image/png', 'purpose' => $purpose];
			};
			// fond blanc opaque et logo dans la zone sûre : la même image sert d'icône masquable (découpée en rond sur Android)
			$manifest['icons'] = [$icon(192, 'any'), $icon(512, 'any'), $icon(512, 'maskable')];
		}
		return $manifest;
	}
}
return new AdminerKawaiiTheme;
