<?php

namespace App\Policies;

use App\Models\ClientPackage;
use App\Models\User;
use App\Policies\Concerns\ChecksOwnership;
use Illuminate\Auth\Access\Response;

class ClientPackagePolicy
{
    use ChecksOwnership;

    /** "Elimina" in the client's card: only the trainer the package was bought from. */
    public function asTrainer(User $user, ClientPackage $package): Response
    {
        return $this->ownedIf($this->ofTrainer($user, $package->trainer_profile_id));
    }
}
