<?php
// Only used by the local PHP development server with the test harness.
if(PHP_SAPI!=='cli-server' || $_SERVER['REMOTE_ADDR']!=='127.0.0.1')exit;
if(!isset($_GET['plain'])){
    $_SERVER['HTTPS']='on';
    if(($_SERVER['HTTP_ORIGIN']??'')==='http://'.$_SERVER['HTTP_HOST'])$_SERVER['HTTP_ORIGIN']='https://'.$_SERVER['HTTP_HOST'];
}
$_SERVER['SCRIPT_NAME']=getenv('SUBFOLDER').'/index.php';
require $_SERVER['DOCUMENT_ROOT'].$_SERVER['SCRIPT_NAME'];
