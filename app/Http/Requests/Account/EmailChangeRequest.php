<?php

namespace App\Http\Requests\Account;

use App\Concerns\PasswordValidationRules;
use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * "Cambia email" in Impostazioni: the new address, free and different from
 * the current one, and the current password (not asked to who signed up with
 * Google and never set one).
 */
class EmailChangeRequest extends FormRequest
{
    use PasswordValidationRules;

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        /** @var User $user */
        $user = $this->user();

        return [
            'email' => [
                'required', 'string', 'lowercase', 'email', 'max:255',
                Rule::unique(User::class, 'email'),
                Rule::notIn([$user->email]),
            ],
            ...($user->password !== null ? ['current_password' => $this->currentPasswordRules()] : []),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.not_in' => 'Questa è già la tua email.',
            'email.unique' => 'Questa email è già usata da un altro account.',
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['email' => mb_strtolower(trim((string) $this->input('email')))]);
    }
}
