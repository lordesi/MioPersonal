<?php

namespace App\Enums;

/**
 * What a member of the team can do in /admin. Saved as text in
 * `users.admin_role`, only for users with the Admin role. The permissions of
 * each one: AdminPermission::roles().
 */
enum AdminRole: string
{
    /** Everything, also the roles of the team. */
    case SuperAdmin = 'super_admin';
    /** Everything but the roles of the team. */
    case Admin = 'admin';
    /** Users, bookings, messages, problems and reports: helps people, doesn't suspend. */
    case Support = 'support';
    /** The numbers only: no names, emails or messages. */
    case Analyst = 'analyst';

    public function label(): string
    {
        return match ($this) {
            self::SuperAdmin => 'Super admin',
            self::Admin => 'Admin',
            self::Support => 'Assistenza',
            self::Analyst => 'Analista',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::SuperAdmin => 'Tutto, compresi i ruoli del team.',
            self::Admin => 'Tutto tranne i ruoli del team.',
            self::Support => 'Utenti, prenotazioni e assistenza; non sospende né elimina.',
            self::Analyst => 'Solo numeri: panoramica, analisi e finanze, senza dati personali.',
        };
    }

    /**
     * @return list<AdminPermission>
     */
    public function permissions(): array
    {
        return array_values(array_filter(
            AdminPermission::cases(),
            fn (AdminPermission $permission) => in_array($this, $permission->roles(), true),
        ));
    }
}
