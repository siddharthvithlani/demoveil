<?php require __DIR__.'/ui.php'; ?>
<body class="center"><main class="gate">
<section class="card">
<svg class="hero" viewBox="0 0 440 130" aria-hidden="true">
<path fill="#35317a" d="M0 77L51 50 97 70 173 30 252 79 312 47 440 87V130H0Z"/>
<circle cx="344" cy="42" r="22" fill="#ffbc58"/>
<path fill="#49438d" d="M0 94L85 82 128 96 214 72 271 94 375 70 440 84V130H0Z"/>
<rect x="135" y="24" width="170" height="92" rx="9" fill="#fff"/><path fill="#d5d9ef" d="M135 42V33a9 9 0 0 1 9-9H296a9 9 0 0 1 9 9V42Z"/>
<g fill="#17163f"><circle cx="147" cy="33" r="3"/><circle cx="157" cy="33" r="3"/><circle cx="167" cy="33" r="3"/></g>
<path fill="#ff654e" d="M149 54H221V62H149Z"/><path fill="#ccd2ef" d="M149 70H205V75H149ZM149 81H212V86H149Z"/>
<path fill="#332f83" d="M264 54L288 61Q288 91 264 103 240 91 240 61Z"/><path fill="none" stroke="#fff" stroke-width="5" d="M254 78L262 86 276 70"/>
</svg>
<div class="pad"><div class="kicker"><?= $isOwnerPage?'DemoVeil':'Private invitation' ?></div>
<h1><?= $isOwnerPage?'Owner sign-in':'Private preview' ?></h1>
<p><?= $isOwnerPage?'Manage invitations and end active sessions.':'Enter your one-time code in the browser you plan to use for the review.' ?></p>
<?php if($error): ?><p class="alert" role="alert"><?= h($error) ?></p><?php endif ?>
<form method="post" action="<?= BASE.($isOwnerPage?'/manage/':'/?enter=1') ?>">
<?= $csrf ?><input type="hidden" name="action" value="login">
<label for="key"><?= $isOwnerPage?'Owner key':'Access code' ?></label>
<input type="<?= $isOwnerPage?'password':'text' ?>" name="key" id="key" autocomplete="<?= $isOwnerPage?'current-password':'off' ?>" spellcheck="false" autocapitalize="off" maxlength="90" required>
<button><?= $isOwnerPage?'Sign in':'Open preview &nbsp; →' ?></button>
</form>
<small><?= $isOwnerPage?'Your session ends after one hour.':'For private review only. Please keep your code and the watermarked preview confidential.' ?></small>
</div></section></main></body></html>
