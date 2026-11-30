<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * "Elimina per me": a message this user no longer sees; the other person
 * still does.
 *
 * @property int $id
 * @property int $message_id
 * @property int $user_id
 */
#[Fillable(['message_id', 'user_id'])]
class MessageHide extends Model
{
    public $timestamps = false;
}
