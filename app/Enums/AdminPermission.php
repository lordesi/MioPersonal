<?php

namespace App\Enums;

/**
 * What can be done in /admin. Each route of the panel asks for one
 * (`->middleware('admin.can:…')`, EnsureAdminCan); the pages get the list of
 * the user's ones (`adminArea.permissions`) to hide menus and buttons.
 */
enum AdminPermission: string
{
    /** "Panoramica". */
    case ViewOverview = 'overview.view';
    /** "Analisi" and "Statistiche": numbers only. */
    case ViewAnalytics = 'analytics.view';
    /** "Finanze". */
    case ViewFinancials = 'financials.view';
    /** "Utenti", "Trainer" and "Prenotazioni": names and emails. */
    case ViewUsers = 'users.view';
    /** "Sospendi", "Elimina account", "Elimina profilo". */
    case ManageUsers = 'users.manage';
    /** Approve or reject trainers and gyms, open their documents. */
    case VerifyProfiles = 'profiles.verify';
    /** "Messaggi" and "Problemi segnalati". */
    case Support = 'support.handle';
    /** "Segnalazioni", "Recensioni" and "Eventi": hide and show contents. */
    case Moderate = 'content.moderate';
    /** "Discipline e città". */
    case ManageCatalog = 'catalog.manage';
    /** "Registro attività". */
    case ViewAuditLog = 'audit.view';
    /** The roles of the team: only a super admin. */
    case ManageTeam = 'team.manage';

    /**
     * @return list<AdminRole>
     */
    public function roles(): array
    {
        return match ($this) {
            self::ViewOverview => AdminRole::cases(),
            self::ViewAnalytics, self::ViewFinancials => [AdminRole::SuperAdmin, AdminRole::Admin, AdminRole::Analyst],
            self::ViewUsers, self::Support, self::Moderate => [AdminRole::SuperAdmin, AdminRole::Admin, AdminRole::Support],
            self::ManageUsers, self::VerifyProfiles, self::ManageCatalog, self::ViewAuditLog => [AdminRole::SuperAdmin, AdminRole::Admin],
            self::ManageTeam => [AdminRole::SuperAdmin],
        };
    }
}
