use anchor_lang::prelude::*;

declare_id!("3khkswKeu9d2sMBLayCzpwJhrqcWt2GrgWNrwS8T38Tr");

pub const ADMIN: Pubkey = pubkey!("2NP3pUFr2sgWuG5uUiCG6f7PMq96eAXaoHwKUL7LTtQ3");

#[program]
pub mod credits {
    use super::*;

    pub fn top_up(ctx: Context<TopUp>, amount: u64) -> Result<()> {
        let c = &mut ctx.accounts.credits;

        c.owner = ctx.accounts.user.key();
        c.bump = ctx.bumps.credits;

        c.balance = c
            .balance
            .checked_add(amount)
            .ok_or(CreditsError::Overflow)?;

        Ok(())
    }

    pub fn spend(ctx: Context<Spend>) -> Result<()> {
        let c = &mut ctx.accounts.credits;

        require!(c.balance > 0, CreditsError::NoCredits);

        c.balance -= 1;

        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct Credits {
    pub owner: Pubkey,
    pub balance: u64,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct TopUp<'info> {
    #[account(
        init_if_needed,
        payer=admin,
        space=8+Credits::INIT_SPACE,
        seeds=[b"credits",user.key().as_ref()],
        bump
    )]
    pub credits: Account<'info, Credits>,

    pub user: SystemAccount<'info>,

    #[account(mut, address=ADMIN)]
    pub admin: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Spend<'info> {
    #[account(
        mut,
        seeds=[b"credits",owner.key().as_ref()],
        bump=credits.bump,
        has_one=owner
    )]
    pub credits: Account<'info, Credits>,
    pub owner: Signer<'info>,
}

#[error_code]
pub enum CreditsError {
    #[msg("No credits left")]
    NoCredits,

    #[msg("Overflow")]
    Overflow,
}
