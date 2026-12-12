<?php
// Routeur de `php -S` : sert theme/* avec un cache agressif (le serveur intégré de PHP n'envoie aucun en-tête de cache :
// sans Last-Modified ni ETag, le navigateur retélécharge chaque CSS et chaque script à chaque page).
// Tout le reste (index.php, ?file=…) est laissé à PHP : `return false`.
$types = ['css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'png' => 'image/png'];
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '');
$file = realpath(__DIR__ . $path);
$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
if (!$file || !isset($types[$ext]) || strpos($file, __DIR__ . '/theme/') !== 0 || !is_file($file)) {
	return false;
}
$mtime = filemtime($file);
$etag = '"' . dechex($mtime) . '-' . dechex(filesize($file)) . '"';
header('Content-Type: ' . $types[$ext]);
// L'URL générée par le plugin porte ?v=<date du fichier> : elle change avec le contenu, donc le fichier est immuable.
// Sans ?v= (accès direct), le navigateur revalide à chaque fois, mais par un 304 sans corps.
header('Cache-Control: ' . (isset($_GET['v']) ? 'public, max-age=31536000, immutable' : 'no-cache'));
header('ETag: ' . $etag);
header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
	http_response_code(304);
	return true;
}
readfile($file);
return true;
