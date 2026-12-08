<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class CreateSecondaryEvaluatorSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new RuntimeException(
                'Esta cuenta de prueba solo puede crearse en local o testing.'
            );
        }

        $created = DB::transaction(function (): bool {
            $role = Role::where('code', 'evaluator')->first();

            if (! $role) {
                throw new RuntimeException(
                    'No existe el rol evaluator. Ejecuta primero RoleSeeder.'
                );
            }

            $email = 'evaluador2@researchflow.local';

            $existingUser = User::where('email', $email)
                ->lockForUpdate()
                ->first();

            if ($existingUser) {
                if (
                    ! $existingUser->active ||
                    ! $existingUser->hasRole('evaluator')
                ) {
                    throw new RuntimeException(
                        'El correo ya existe, pero su estado o rol no coincide. '
                        . 'No se modificó la cuenta existente.'
                    );
                }

                return false;
            }

            $user = User::create([
                'name' => 'Evaluador Secundario',
                'email' => $email,
                'password_hash' => Hash::make(
                    'ResearchFlowDemo2026!'
                ),
                'active' => true,
            ]);

            $user->assignRoles(['evaluator']);

            return true;
        });

        if ($created) {
            $this->command->info(
                'Cuenta de Evaluador Secundario creada correctamente.'
            );
        } else {
            $this->command->info(
                'La cuenta ya existe y es válida. No se realizaron cambios.'
            );
        }
    }
}